import { randomUUID } from 'crypto';
import { Injectable, NotFoundException, ForbiddenException, BadRequestException, Inject } from '@nestjs/common';
import { ProductsRepository } from '../repositories/products.repository';
import { CategoriesService } from '../../categories/services/categories.service';
import { AttributesService } from '../../categories/services/attributes.service';
import { InteractionsService } from '../../interactions/services/interactions.service';
import { SavedSearchesService } from '../../saved-searches/services/saved-searches.service';
import { CreateProductDto, CreateBulkProductsDto, UpdateProductDto, ListingSearchQueryDto, AdminCreateProductDto } from '../dto/product.dto';
import { RedisService } from '../../../shared/redis/redis.service';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { ProductStatus, Prisma } from '@prisma/client';
import { S3Service } from '../../../shared/services/s3.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { AdminSettingsService } from '../../admin/settings/admin-settings.service';

// Legal (fromStatus -> toStatuses) edges for the status changes that flow
// through updateProduct()'s explicitStatus branch (publish/pause/resume/
// sold/archive/renew). Admin approve/reject go through their own dedicated
// methods and aren't governed by this table. Without this, every one of
// those dedicated endpoints would let a caller, say, pause an already-SOLD
// listing or resume one that was never paused - the only thing stopping an
// illegal jump was "is this different from the current status", which
// isn't a legality check at all.
const PRODUCT_STATUS_TRANSITIONS: Record<ProductStatus, ProductStatus[]> = {
  [ProductStatus.DRAFT]: [ProductStatus.PENDING, ProductStatus.ARCHIVED],
  [ProductStatus.PENDING]: [ProductStatus.ARCHIVED],
  [ProductStatus.UNDER_REVIEW]: [ProductStatus.ARCHIVED],
  [ProductStatus.APPROVED]: [ProductStatus.PAUSED, ProductStatus.SOLD, ProductStatus.ARCHIVED],
  [ProductStatus.PAUSED]: [ProductStatus.PENDING, ProductStatus.ARCHIVED],
  [ProductStatus.REJECTED]: [ProductStatus.PENDING, ProductStatus.ARCHIVED],
  [ProductStatus.EXPIRED]: [ProductStatus.PENDING, ProductStatus.ARCHIVED],
  [ProductStatus.SOLD]: [],
  [ProductStatus.ARCHIVED]: [],
};

@Injectable()
export class ProductsService {
  constructor(
    private readonly productsRepo: ProductsRepository,
    private readonly categoriesService: CategoriesService,
    private readonly attributesService: AttributesService,
    private readonly redisService: RedisService,
    private readonly s3Service: S3Service,
    private readonly interactionsService: InteractionsService,
    private readonly savedSearchesService: SavedSearchesService,
    @InjectQueue('product-image-compression') private readonly imageCompressionQueue: Queue,
    @InjectQueue('product-thumbnail-generation') private readonly thumbnailGenerationQueue: Queue,
    @InjectQueue('product-expiration') private readonly expirationQueue: Queue,
    @InjectQueue('search-index-update') private readonly searchIndexQueue: Queue,
    @InjectQueue('notification') private readonly notificationQueue: Queue,
    private readonly eventEmitter: EventEmitter2,
    private readonly adminSettingsService: AdminSettingsService,
  ) {}

  async createProduct(dto: CreateProductDto, sellerId: string) {
    // 1. Verify Category exists
    const category = await this.categoriesService.getCategoryDetails(dto.categoryId);
    if (!category) {
      throw new NotFoundException(`Category with ID ${dto.categoryId} not found`);
    }

    // 2. Validate Dynamic Attributes Schema
    if (dto.attributes) {
      await this.validateProductAttributes(dto.categoryId, dto.attributes);
    }

    // 3. Generate unique slug from title
    const slug = await this.generateUniqueSlug(dto.title);

    // 4. Create Product
    const product = await this.productsRepo.create({
      product: {
        sellerId,
        categoryId: dto.categoryId,
        subcategoryId: dto.subcategoryId || null,
        brandId: dto.brandId || null,
        title: dto.title,
        slug,
        description: dto.description,
        condition: dto.condition,
        price: dto.price,
        currency: dto.currency || 'INR',
        negotiable: dto.negotiable || false,
        quantity: dto.quantity || 1,
        status: ProductStatus.PENDING, // Direct transition to Pending moderation review on publish
        createdBy: sellerId,
      },
      location: {
        country: dto.location.country,
        state: dto.location.state,
        city: dto.location.city,
        area: dto.location.area,
        zipCode: dto.location.zipCode,
        latitude: dto.location.latitude,
        longitude: dto.location.longitude,
      },
      attributes: dto.attributes,
    });

    // 5. Audit Transition
    await this.productsRepo.createStatusHistory({
      productId: product!.id,
      fromStatus: ProductStatus.DRAFT,
      toStatus: ProductStatus.PENDING,
      comment: 'Listing created and submitted for review',
      changedById: sellerId,
    });

    // 6. Queue Search Index & Notifications
    await this.searchIndexQueue.add('index', { action: 'CREATE', productId: product!.id });
    // Notifies admins that a listing needs review - NOT the seller who
    // created it (this previously targeted `userId: sellerId`, so a seller
    // submitting a listing "notified" themselves and no admin ever heard
    // about it at all).
    await this.notificationQueue.add('send', {
      type: 'LISTING_SUBMITTED',
      listingId: product!.id,
      sellerId,
      title: product!.title,
    });

    // 7. Emit product created event for auto-creating seller profile
    this.eventEmitter.emit('product.created', {
      productId: product!.id,
      sellerId,
      title: product!.title,
    });

    return product;
  }

  /** Bulk listing creation - KYC-mandatory. A single listing (createProduct
   * above) stays KYC-optional by design; bulk is the one path that requires
   * a completed, APPROVED KYC verification (Profile.verifiedBadge === true -
   * the same real flag KycService.approveKyc/rejectKyc set, not a new
   * concept). Rejected server-side with a clear reason if unverified - this
   * is the actual enforcement; the frontend's own gating is advisory only.
   * Reuses createProduct per item so every validation/side-effect it already
   * has (category check, slug generation, status history, search indexing,
   * admin notification) applies identically to each bulk item - no
   * duplicated listing-creation logic. One item's failure doesn't abort the
   * rest; the response reports both sides so the caller can retry just the
   * failed ones.
   */
  async createBulkProducts(dto: CreateBulkProductsDto, sellerId: string) {
    const isVerified = await this.productsRepo.isSellerKycVerified(sellerId);
    if (!isVerified) {
      throw new ForbiddenException(
        'KYC verification is required to use bulk listing. Please complete KYC verification and try again.',
      );
    }

    const created: any[] = [];
    const failed: { index: number; title: string; error: string }[] = [];

    for (let i = 0; i < dto.items.length; i++) {
      try {
        const product = await this.createProduct(dto.items[i], sellerId);
        created.push(product);
      } catch (err: any) {
        failed.push({ index: i, title: dto.items[i]?.title || `Item ${i + 1}`, error: err?.message || 'Failed to create this listing' });
      }
    }

    return { created, failed, totalRequested: dto.items.length, totalCreated: created.length, totalFailed: failed.length };
  }

  async updateProduct(id: string, dto: UpdateProductDto, sellerId: string, isAdmin = false) {
    const product = await this.productsRepo.findById(id);
    if (!product) {
      throw new NotFoundException(`Listing with ID ${id} not found`);
    }

    // Auth validation
    if (product.sellerId !== sellerId && !isAdmin) {
      throw new ForbiddenException('You do not have permission to modify this listing');
    }

    const updateProductData: any = {
      description: dto.description,
      condition: dto.condition,
      price: dto.price,
      currency: dto.currency,
      negotiable: dto.negotiable,
      quantity: dto.quantity,
      updatedBy: sellerId,
    };

    // If title changes, update slug
    if (dto.title && dto.title !== product.title) {
      updateProductData.title = dto.title;
      updateProductData.slug = await this.generateUniqueSlug(dto.title);
    }

    // Re-verify category if modified
    if (dto.categoryId && dto.categoryId !== product.categoryId) {
      const category = await this.categoriesService.getCategoryDetails(dto.categoryId);
      if (!category) {
        throw new NotFoundException(`Category with ID ${dto.categoryId} not found`);
      }
      updateProductData.categoryId = dto.categoryId;
    }

    // Validate attributes schema
    const updatedAttrs = dto.attributes;
    if (updatedAttrs) {
      const catId = dto.categoryId || product.categoryId;
      await this.validateProductAttributes(catId, updatedAttrs);
    }

    // Clean location update payload
    let updateLocationData: any = undefined;
    if (dto.location) {
      updateLocationData = {
        country: dto.location.country,
        state: dto.location.state,
        city: dto.location.city,
        area: dto.location.area,
        zipCode: dto.location.zipCode,
        latitude: dto.location.latitude,
        longitude: dto.location.longitude,
      };
    }

    // OLX business logic: editing a listing reverts it to Pending approval.
    // `dto.status` is not part of the public UpdateProductDto shape - an
    // ordinary PUT :id request can never set it, since the global
    // ValidationPipe (whitelist + forbidNonWhitelisted) strips any unknown
    // property before this method ever sees it. Only the controller's own
    // internal lifecycle actions (publish/archive/pause/resume/renew/sold)
    // pass it, via `{ status } as any`, so it's safe to honor here.
    let targetStatus = product.status;
    const explicitStatus = (dto as any).status as ProductStatus | undefined;
    if (explicitStatus && explicitStatus !== product.status) {
      const legalTargets = PRODUCT_STATUS_TRANSITIONS[product.status] || [];
      if (!legalTargets.includes(explicitStatus)) {
        throw new BadRequestException(
          `Cannot move listing from ${product.status} to ${explicitStatus}`,
        );
      }
      targetStatus = explicitStatus;
      updateProductData.status = explicitStatus;

      await this.productsRepo.createStatusHistory({
        productId: id,
        fromStatus: product.status,
        toStatus: explicitStatus,
        comment: 'Status changed via listing lifecycle action',
        changedById: sellerId,
      });
    } else if (product.status === ProductStatus.APPROVED && !isAdmin) {
      targetStatus = ProductStatus.PENDING;
      updateProductData.status = ProductStatus.PENDING;

      await this.productsRepo.createStatusHistory({
        productId: id,
        fromStatus: ProductStatus.APPROVED,
        toStatus: ProductStatus.PENDING,
        comment: 'Listing updated by seller, reverted to review status',
        changedById: sellerId,
      });
    }

    const updated = await this.productsRepo.update(id, {
      product: updateProductData,
      location: updateLocationData,
      attributes: updatedAttrs,
    });

    // Invalidate details caches
    await this.invalidateListingCache(id, product.slug);
    if (updateProductData.slug) {
      await this.invalidateListingCache(id, updateProductData.slug);
    }

    // Trigger Search re-index
    await this.searchIndexQueue.add('index', { action: 'UPDATE', productId: id });

    return updated;
  }

  /** Seller marks a listing Sold and selects the buyer who completed the
   * transaction - the sole legitimate source of seller-review eligibility
   * (see RatingEligibility in schema.prisma). Falls back to the plain
   * explicit-status path (no buyerId) for full backward compatibility: a
   * seller can still mark something sold without an app-tracked buyer,
   * exactly as before, and no Order/eligibility is created in that case.
   */
  async markSoldWithBuyer(id: string, sellerId: string, buyerId?: string) {
    const product = await this.productsRepo.findById(id);
    if (!product) {
      throw new NotFoundException(`Listing with ID ${id} not found`);
    }
    if (product.sellerId !== sellerId) {
      throw new ForbiddenException('You do not have permission to modify this listing');
    }

    if (!buyerId) {
      // Legacy path: no buyer selected, no rating eligibility created.
      return this.updateProduct(id, { status: ProductStatus.SOLD } as any, sellerId);
    }

    const legalTargets = PRODUCT_STATUS_TRANSITIONS[product.status] || [];
    if (!legalTargets.includes(ProductStatus.SOLD)) {
      throw new BadRequestException(`Cannot move listing from ${product.status} to SOLD`);
    }
    if (buyerId === sellerId) {
      throw new BadRequestException('You cannot select yourself as the buyer');
    }

    const buyer = await this.productsRepo.findActiveUserById(buyerId);
    if (!buyer || buyer.deletedAt) {
      throw new NotFoundException('Selected buyer not found');
    }

    const hasInteraction = await this.productsRepo.hasGenuineInteraction(id, sellerId, buyerId);
    if (!hasInteraction) {
      throw new BadRequestException(
        'This user has no prior interaction (chat or offer) with this listing, so they cannot be selected as the buyer.',
      );
    }

    // Configurable rather than hardcoded (see SystemSetting
    // 'rating_eligibility_expiry_days', admin-editable, defaults to 30).
    let expiryDays = 30;
    try {
      const setting = await this.adminSettingsService.getSettingByKey('rating_eligibility_expiry_days');
      const value = (setting?.value as any)?.value;
      if (typeof value === 'number' && value > 0) expiryDays = value;
    } catch {
      // Setting missing (e.g. pre-seed environment) - fall back to default.
    }
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + expiryDays);

    const { order, eligibility } = await this.productsRepo.markSoldWithBuyerTransaction({
      productId: id,
      sellerId,
      buyerId,
      price: product.price,
      currency: product.currency,
      expiresAt,
    });

    await this.invalidateListingCache(id, product.slug);
    await this.searchIndexQueue.add('index', { action: 'UPDATE', productId: id });

    // Non-critical side effect (buyer notification) - the sale, order, and
    // eligibility are already durably committed above regardless of this.
    this.eventEmitter.emit('product.sold', {
      productId: id,
      productTitle: product.title,
      sellerId,
      buyerId,
      orderId: order.id,
      eligibilityId: eligibility.id,
      expiresAt,
    });

    return this.productsRepo.findById(id);
  }

  async deleteProduct(id: string, sellerId: string, isAdmin = false) {
    const product = await this.productsRepo.findById(id);
    if (!product) {
      throw new NotFoundException(`Listing with ID ${id} not found`);
    }

    if (product.sellerId !== sellerId && !isAdmin) {
      throw new ForbiddenException('You do not have permission to delete this listing');
    }

    await this.productsRepo.softDelete(id, sellerId);
    await this.invalidateListingCache(id, product.slug);

    // Sync Search Index
    await this.searchIndexQueue.add('index', { action: 'DELETE', productId: id });

    return { id, deletedAt: new Date() };
  }

  async viewListing(idOrSlug: string, userId?: string, ipAddress?: string, userAgent?: string) {
    const product = await this.getListingDetails(idOrSlug);

    // Buffering views in Redis using Sorted Set or simple counter to prevent write bottleneck
    // We increment a general page views counter for the product
    const bufferKey = `product:views:buffer:${product.id}`;
    await this.redisService.set(bufferKey, '1'); // will be processed by worker

    // Track unique views: Redis HyperLogLog or simple set
    const uniqueViewersKey = `product:views:unique:${product.id}`;
    const viewerId = userId || ipAddress || 'anonymous';
    
    // Add viewer to check uniqueness
    const isNewViewer = await this.redisService.exists(uniqueViewersKey);
    // Wait, let's keep it simple: we can push views to a queue to record detail records asynchronously
    await this.redisService.set(`views:log:${product.id}:${Date.now()}`, JSON.stringify({ userId, ipAddress, userAgent }));

    if (userId) {
      await this.interactionsService.recordRecentlyViewed(userId, product.id);
    }

    return product;
  }

  async getListingDetails(idOrSlug: string) {
    const cacheKey = `product:detail:${idOrSlug}`;
    
    // Check Cache
    try {
      const cached = await this.redisService.get(cacheKey);
      if (cached) {
        return JSON.parse(cached);
      }
    } catch (err) {}

    let product = await this.productsRepo.findById(idOrSlug);
    if (!product) {
      product = await this.productsRepo.findBySlug(idOrSlug);
    }

    if (!product) {
      throw new NotFoundException(`Listing with ID or Slug ${idOrSlug} not found`);
    }

    // Cache result
    try {
      await this.redisService.set(cacheKey, JSON.stringify(product), 1800); // 30 minutes TTL
    } catch (err) {}

    return product;
  }

  async getMyListings(sellerId: string, query: ListingSearchQueryDto) {
    const skip = (query.page! - 1) * query.limit!;
    const where: Prisma.ProductWhereInput = {
      sellerId,
    };

    if (query.status) {
      where.status = query.status;
    }

    const items = await this.productsRepo.findAll({
      skip,
      take: query.limit!,
      where,
    });

    const total = await this.productsRepo.count(where);

    return { items, total, page: query.page, limit: query.limit };
  }

  // statusOverride is for trusted, guard-protected admin callers only (e.g.
  // AdminProductsController.findPending). query.status is deliberately never
  // read here even though ListingSearchQueryDto declares it: this method is
  // also called directly by the public, unauthenticated `GET /products`
  // endpoint, and honoring a client-supplied status would let anyone request
  // ?status=PENDING/REJECTED and see un-moderated listings.
  async findPublicListings(query: ListingSearchQueryDto, statusOverride?: ProductStatus) {
    const skip = (query.page! - 1) * query.limit!;

    const where: Prisma.ProductWhereInput = {
      status: statusOverride || ProductStatus.APPROVED,
    };

    if (query.sellerId) {
      where.sellerId = query.sellerId;
    }
    if (query.categoryId) {
      where.categoryId = query.categoryId;
    }
    if (query.subcategoryId) {
      where.subcategoryId = query.subcategoryId;
    }
    if (query.condition) {
      where.condition = query.condition;
    }
    if (query.minPrice !== undefined || query.maxPrice !== undefined) {
      where.price = {};
      if (query.minPrice !== undefined) where.price.gte = query.minPrice;
      if (query.maxPrice !== undefined) where.price.lte = query.maxPrice;
    }
    if (query.city) {
      where.location = {
        city: { equals: query.city, mode: 'insensitive' },
      };
    }
    if (query.keyword) {
      where.OR = [
        { title: { contains: query.keyword, mode: 'insensitive' } },
        { description: { contains: query.keyword, mode: 'insensitive' } },
      ];
    }

    const items = await this.productsRepo.findAll({
      skip,
      take: query.limit!,
      where,
      orderBy: query.sortBy ? { [query.sortBy]: query.sortOrder || 'desc' } : undefined,
    });

    const total = await this.productsRepo.count(where);

    return { items, total, page: query.page, limit: query.limit };
  }

  // --- S3 Presigned URLs & Media upload ---
  async generatePresignedMediaUrl(
    productId: string,
    fileName: string,
    fileType: string,
    sellerId: string,
  ) {
    const product = await this.productsRepo.findById(productId);
    if (!product) {
      throw new NotFoundException(`Listing with ID ${productId} not found`);
    }

    if (product.sellerId !== sellerId) {
      throw new ForbiddenException('You do not own this listing');
    }

    const category = fileType.startsWith('video/') ? 'listing_videos' : 'listing_images';
    const s3Data = await this.s3Service.generatePresignedUploadUrl(
      sellerId,
      fileName,
      category,
      fileType,
    );

    return s3Data;
  }

  async attachImage(productId: string, fileUrl: string, fileKey: string, sortOrder = 0, sellerId?: string) {
    // Previously anyone logged in could attach images to any listing.
    if (sellerId) {
      const owned = await this.productsRepo.findById(productId);
      if (!owned) throw new NotFoundException(`Listing with ID ${productId} not found`);
      if (owned.sellerId !== sellerId) throw new ForbiddenException('You do not own this listing');
    }
    const img = await this.productsRepo.addImage({
      productId,
      originalUrl: fileUrl,
      fileKey,
      sortOrder,
      mimeType: 'image/jpeg',
    });

    // Queue compression and thumbnail extraction jobs
    await this.imageCompressionQueue.add('compress', { imageId: img.id });
    await this.thumbnailGenerationQueue.add('generate-thumbnail', { imageId: img.id, type: 'IMAGE' });

    // getListingDetails caches the full product (images included) for 30
    // minutes. Every other mutation (update/delete/approve/reject) already
    // invalidates that cache, but attaching an image never did - so any
    // view of the listing before an upload finished (a very likely race:
    // the sell flow creates the listing, then uploads photos to it
    // afterward, and the seller's own "View Listing" link goes straight to
    // the detail page) permanently cached a zero-images snapshot for the
    // full TTL, regardless of how many photos were actually attached
    // moments later. Confirmed live: a real uploaded+attached image never
    // appeared in GET /products/:id until this was fixed.
    const product = await this.productsRepo.findById(productId);
    if (product) {
      await this.invalidateListingCache(productId, product.slug);
    }

    return img;
  }

  /** Server-side variant of getUploadUrl + attachImage (see
   * POST /products/:id/images/upload). */
  async uploadAndAttachImage(
    productId: string,
    file: { buffer: Buffer; mimetype: string },
    sortOrder: number,
    userId: string,
    isAdmin: boolean,
  ) {
    const product = await this.productsRepo.findById(productId);
    if (!product) throw new NotFoundException(`Listing with ID ${productId} not found`);
    if (!isAdmin && product.sellerId !== userId) {
      throw new ForbiddenException('You do not own this listing');
    }
    const ext = file.mimetype.split('/')[1] === 'jpeg' ? 'jpg' : file.mimetype.split('/')[1];
    const fileKey = `listing_images/${product.sellerId}/${randomUUID()}.${ext}`;
    const fileUrl = await this.s3Service.uploadBuffer(file.buffer, fileKey, file.mimetype);
    return this.attachImage(productId, fileUrl, fileKey, sortOrder);
  }

  async deleteImage(imageId: string, sellerId: string) {
    const image = await this.productsRepo.findImageById(imageId);
    if (!image) {
      throw new NotFoundException(`Image with ID ${imageId} not found`);
    }

    const product = await this.productsRepo.findById(image.productId);
    if (product?.sellerId !== sellerId) {
      throw new ForbiddenException('You do not own this listing');
    }

    await this.productsRepo.deleteImage(imageId);
    if (image.fileKey) {
      await this.s3Service.deleteFile(image.fileKey);
    }

    if (product) {
      await this.invalidateListingCache(image.productId, product.slug);
    }

    return { id: imageId, success: true };
  }

  // --- Workflow Moderation ---
  /** Admin "Add Listing": create on behalf of a seller. The admin portal's
   * Add Listing page used to be a mock that never called any API. */
  async adminCreateProduct(dto: AdminCreateProductDto, adminId: string) {
    if (!(await this.productsRepo.activeUserExists(dto.sellerId))) {
      throw new NotFoundException('Seller account not found');
    }
    if (dto.brandId && !(await this.productsRepo.activeBrandExists(dto.brandId))) {
      throw new NotFoundException('Brand not found');
    }

    const { sellerId, status, ...productDto } = dto;
    const created = await this.createProduct(productDto as CreateProductDto, sellerId);
    await this.productsRepo.update(created!.id, { product: { createdBy: adminId } });

    const target = status || 'APPROVED';
    if (target === 'APPROVED') {
      return this.approveProduct(created!.id, adminId);
    }
    if (target === 'DRAFT') {
      await this.productsRepo.update(created!.id, { product: { status: ProductStatus.DRAFT } });
      await this.invalidateListingCache(created!.id, created!.slug);
    }
    return this.productsRepo.findById(created!.id);
  }

  async approveProduct(id: string, moderatorId: string) {
    const product = await this.productsRepo.findById(id);
    if (!product) {
      throw new NotFoundException(`Listing with ID ${id} not found`);
    }

    const now = new Date();
    const expiresAt = new Date();
    expiresAt.setDate(now.getDate() + 30); // 30 day expiration window

    const updated = await this.productsRepo.update(id, {
      product: {
        status: ProductStatus.APPROVED,
        publishedAt: now,
        expiresAt,
        updatedBy: moderatorId,
      },
    });

    await this.productsRepo.createStatusHistory({
      productId: id,
      fromStatus: product.status,
      toStatus: ProductStatus.APPROVED,
      comment: 'Listing approved by moderator',
      changedById: moderatorId,
    });

    await this.invalidateListingCache(id, product.slug);
    await this.searchIndexQueue.add('index', { action: 'UPDATE', productId: id });
    await this.notificationQueue.add('send', {
      type: 'LISTING_APPROVED',
      userId: product.sellerId,
      listingId: id,
      title: product.title,
    });

    // Alert anyone whose saved search matches this now-live listing. Best
    // effort - a matching failure shouldn't block the approval itself.
    this.savedSearchesService
      .notifyMatchingSearches(
        { id, title: product.title, categoryId: product.categoryId, sellerId: product.sellerId },
        (product as any).location?.city,
      )
      .catch(() => undefined);

    return updated;
  }

  async rejectProduct(id: string, reason: string, moderatorId: string) {
    const product = await this.productsRepo.findById(id);
    if (!product) {
      throw new NotFoundException(`Listing with ID ${id} not found`);
    }

    const updated = await this.productsRepo.update(id, {
      product: {
        status: ProductStatus.REJECTED,
        rejectionReason: reason,
        updatedBy: moderatorId,
      },
    });

    await this.productsRepo.createStatusHistory({
      productId: id,
      fromStatus: product.status,
      toStatus: ProductStatus.REJECTED,
      comment: `Rejected: ${reason}`,
      changedById: moderatorId,
    });

    await this.invalidateListingCache(id, product.slug);
    await this.notificationQueue.add('send', {
      type: 'LISTING_REJECTED',
      userId: product.sellerId,
      listingId: id,
      title: product.title,
      metadata: { reason },
    });

    return updated;
  }

  // --- Promotions & Promoted Badges ---
  async promoteFeatured(id: string, durationDays: number) {
    const product = await this.productsRepo.findById(id);
    if (!product) {
      throw new NotFoundException(`Listing with ID ${id} not found`);
    }

    const featuredUntil = new Date();
    featuredUntil.setDate(featuredUntil.getDate() + durationDays);

    await this.productsRepo.createFeatured({
      productId: id,
      durationDays,
      endDate: featuredUntil,
    });

    const updated = await this.productsRepo.update(id, {
      product: {
        featuredUntil,
      },
    });

    await this.invalidateListingCache(id, product.slug);
    return updated;
  }

  async promoteBoost(id: string, packageName: string) {
    const product = await this.productsRepo.findById(id);
    if (!product) {
      throw new NotFoundException(`Listing with ID ${id} not found`);
    }

    const boostUntil = new Date();
    boostUntil.setDate(boostUntil.getDate() + 7); // Default package: 7 days boost

    await this.productsRepo.createBoosted({
      productId: id,
      packageName,
      endDate: boostUntil,
    });

    const updated = await this.productsRepo.update(id, {
      product: {
        boostUntil,
      },
    });

    await this.invalidateListingCache(id, product.slug);
    return updated;
  }

  // --- Helper Methods ---

  private async generateUniqueSlug(title: string): Promise<string> {
    const clean = title
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');

    const randSuffix = Math.floor(1000 + Math.random() * 9000);
    const slug = `${clean}-${randSuffix}`;

    const existing = await this.productsRepo.findBySlug(slug);
    if (existing) {
      return this.generateUniqueSlug(title);
    }
    return slug;
  }

  private async validateProductAttributes(categoryId: string, attributes: { attributeId: string; value: string }[]) {
    const schema = await this.attributesService.getCategoryAttributes(categoryId, true);
    const userAttrMap = new Map(attributes.map((a) => [a.attributeId, a.value]));

    for (const field of schema) {
      const value = userAttrMap.get(field.id);

      if (field.isRequired && (value === undefined || value === null || value.trim() === '')) {
        throw new BadRequestException(`Category attribute '${field.name}' is required`);
      }

      if (value !== undefined && value !== null && value.trim() !== '') {
        if (field.minLength && value.length < field.minLength) {
          throw new BadRequestException(`Attribute '${field.name}' value must be at least ${field.minLength} chars`);
        }
        if (field.maxLength && value.length > field.maxLength) {
          throw new BadRequestException(`Attribute '${field.name}' value must not exceed ${field.maxLength} chars`);
        }

        if (field.type === 'NUMBER' || field.type === 'DECIMAL') {
          const num = Number(value);
          if (isNaN(num)) {
            throw new BadRequestException(`Attribute '${field.name}' must be a valid number`);
          }
          if (field.minValue !== null && num < field.minValue) {
            throw new BadRequestException(`Attribute '${field.name}' must be at least ${field.minValue}`);
          }
          if (field.maxValue !== null && num > field.maxValue) {
            throw new BadRequestException(`Attribute '${field.name}' must be at most ${field.maxValue}`);
          }
        }

        if (field.regex) {
          const rx = new RegExp(field.regex);
          if (!rx.test(value)) {
            throw new BadRequestException(`Attribute '${field.name}' is invalid in format`);
          }
        }
      }
    }
  }

  private async invalidateListingCache(id: string, slug: string) {
    try {
      await this.redisService.del(`product:detail:${id}`);
      await this.redisService.del(`product:detail:${slug}`);
    } catch (err) {}
  }
}
