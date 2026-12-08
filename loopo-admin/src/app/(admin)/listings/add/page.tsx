'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { categoriesService, brandsService, usersService } from '@/services/admin.service';
import api from '@/services/api';
import {
  Box,
  Card,
  Typography,
  TextField,
  Button,
  Select,
  MenuItem,
  FormControl,
  FormHelperText,
  Grid2 as Grid,
  RadioGroup,
  Radio,
  Chip,
  IconButton,
  Divider,
  Step,
  StepLabel,
  Stepper,
  Avatar,
  Switch,
  FormControlLabel,
  Autocomplete,
  Alert,
  CircularProgress,
} from '@mui/material';
import {
  CloudUpload,
  Close,
  CheckCircle,
  Help,
  Check,
  ArrowBack,
  ArrowForward,
} from '@mui/icons-material';

// ─── Step definitions ───────────────────────────────────────────────────────
const STEPS = [
  { label: 'Basic Information', desc: 'Add product details' },
  { label: 'Images', desc: 'Upload product images' },
  { label: 'Price & Details', desc: 'Set price and condition' },
  { label: 'Additional Info', desc: 'More listing details' },
  { label: 'Preview', desc: 'Review and publish' },
];

// ─── Real lookup data ────────────────────────────────────────────────────────
// This page used to use hardcoded category / subcategory / brand lists, so a
// category or brand created in the admin never appeared here, and "Publish"
// only flipped local state - nothing was ever saved.
interface CategoryOpt { id: string; name: string; parentId: string | null; isActive?: boolean }
interface BrandOpt { id: string; name: string; categoryId: string | null }
interface SellerOpt { id: string; label: string }
interface Lookups {
  categories: CategoryOpt[];
  brands: BrandOpt[];
}

const CONDITION_TO_ENUM: Record<string, string> = {
  'New': 'NEW', 'Like New': 'LIKE_NEW', 'Good': 'GOOD', 'Fair': 'FAIR', 'Poor': 'POOR',
};

const childrenOf = (cats: CategoryOpt[], parentId: string) => cats.filter((c) => c.parentId === parentId);

// ─── Completion logic ────────────────────────────────────────────────────────
// Step 1 required: category, subcategory, brand, title (≥3 chars), description (≥20 chars)
const isStep1Complete = (f: FormState, lk: Lookups) =>
  Object.values(getStep1Errors(f, lk)).every((e) => !e);

// Step 2 required: at least 1 image
const isStep2Complete = (images: File[]) => images.length >= 1;

// Step 3 required: price > 0 and condition selected
const isStep3Complete = (f: FormState) => f.price > 0 && !!f.condition;

// Step 4 required: location city & state filled
const isStep4Complete = (f: FormState) => f.locationCity.trim().length > 0 && f.locationState.trim().length > 0;

// Step 5: complete when listing has been submitted successfully (set externally)
const isStep5Complete = (submitted: boolean) => submitted;

// ─── Per-step errors ─────────────────────────────────────────────────────────
function getStep1Errors(f: FormState, lk: Lookups) {
  const hasSubcats = !!f.category && childrenOf(lk.categories, f.category).length > 0;
  return {
    sellerId: !f.sellerId ? 'Seller is required' : '',
    category: !f.category ? 'Category is required' : '',
    subcategory: hasSubcats && !f.subcategory ? 'Subcategory is required' : '',
    brand: '',
    title: f.title.trim().length < 3 ? 'Title must be at least 3 characters' : f.title.trim().length > 100 ? 'Title must be at most 100 characters' : '',
    description: f.description.trim().length < 20 ? 'Description must be at least 20 characters' : '',
  };
}

function getStep2Errors(images: File[]) {
  return { images: images.length < 1 ? 'At least 1 image is required' : '' };
}

function getStep3Errors(f: FormState) {
  return {
    price: f.price <= 0 ? 'Price must be greater than 0' : f.price > 100000000 ? 'Price is too large' : '',
    condition: !f.condition ? 'Condition is required' : '',
  };
}

function getStep4Errors(f: FormState) {
  return {
    locationCity: !f.locationCity.trim() ? 'City is required' : '',
    locationState: !f.locationState.trim() ? 'State is required' : '',
  };
}

// ─── Types ───────────────────────────────────────────────────────────────────
interface FormState {
  sellerId: string;
  sellerLabel: string;
  /** Category / subcategory / brand hold real ids. */
  category: string;
  subcategory: string;
  brand: string;
  model: string;
  title: string;
  description: string;
  condition: string;
  availability: string;
  price: number;
  negotiable: boolean;
  currency: string;
  locationCity: string;
  locationState: string;
  locationCountry: string;
}

const INITIAL_FORM: FormState = {
  sellerId: '',
  sellerLabel: '',
  category: '',
  subcategory: '',
  brand: '',
  model: '',
  title: '',
  description: '',
  condition: '',
  availability: 'In Stock',
  price: 0,
  negotiable: false,
  currency: 'INR',
  locationCity: '',
  locationState: '',
  locationCountry: 'India',
};

// ─── Custom StepIcon ─────────────────────────────────────────────────────────
function CustomStepIcon({ completed, active, stepNumber }: { completed: boolean; active: boolean; stepNumber: number }) {
  if (completed) {
    return (
      <Box sx={{
        width: 32, height: 32, borderRadius: '50%',
        bgcolor: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        <Check sx={{ color: 'white', fontSize: 16 }} />
      </Box>
    );
  }
  if (active) {
    return (
      <Box sx={{
        width: 32, height: 32, borderRadius: '50%',
        bgcolor: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center',
        boxShadow: '0 0 0 4px #dbeafe',
      }}>
        <Typography sx={{ color: 'white', fontSize: 13, fontWeight: 700 }}>{stepNumber}</Typography>
      </Box>
    );
  }
  return (
    <Box sx={{
      width: 32, height: 32, borderRadius: '50%',
      bgcolor: '#e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'center',
    }}>
      <Typography sx={{ color: '#94a3b8', fontSize: 13, fontWeight: 600 }}>{stepNumber}</Typography>
    </Box>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────
export default function AddListingPage() {
  const router = useRouter();
  // Step navigation
  const [currentStep, setCurrentStep] = useState(0);

  // Real categories + brands
  const [lookups, setLookups] = useState<Lookups>({ categories: [], brands: [] });
  const [lookupsError, setLookupsError] = useState<string | null>(null);
  useEffect(() => {
    Promise.allSettled([
      categoriesService.getAll({ all: true, status: 'active' }),
      brandsService.getAll({ take: 500, status: 'active' }),
    ]).then(([catRes, brandRes]) => {
      const unwrap = (r: any): any[] => {
        if (r.status !== 'fulfilled') return [];
        const d = r.value?.data?.data;
        return Array.isArray(d) ? d : Array.isArray(d?.data) ? d.data : Array.isArray(d?.items) ? d.items : [];
      };
      const categories = unwrap(catRes).map((c: any) => ({ id: c.id, name: c.name, parentId: c.parentId ?? null, isActive: c.isActive }));
      const brands = unwrap(brandRes).map((b: any) => ({ id: b.id, name: b.name, categoryId: b.categoryId ?? null }));
      setLookups({ categories, brands });
      if (catRes.status === 'rejected') setLookupsError('Could not load categories. Check your permissions or the backend.');
    });
  }, []);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Form state (single source of truth)
  const [form, setForm] = useState<FormState>(INITIAL_FORM);

  // Image state
  const [images, setImages] = useState<File[]>([]);
  const [imagePreviews, setImagePreviews] = useState<string[]>([]);

  // Additional misc state
  const [highlights, setHighlights] = useState<string[]>([]);
  const [highlightInput, setHighlightInput] = useState('');
  const [submitted, setSubmitted] = useState(false);

  // ── Touched state — set when user attempts to advance ────────────────────
  const [touched, setTouched] = useState(false);

  // ── Field updater ─────────────────────────────────────────────────────────
  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm(prev => ({ ...prev, [key]: value }));
  };

  // ── Image handlers ────────────────────────────────────────────────────────
  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const selected = Array.from(e.target.files);
      e.target.value = '';
      const bad = selected.find((f) => !/^image\/(jpeg|png|webp)$/.test(f.type) || f.size > 5 * 1024 * 1024);
      if (bad) {
        alert(`${bad.name}: only JPG, PNG or WEBP images under 5MB are allowed`);
        return;
      }
      if (images.length + selected.length > 10) {
        alert('You can upload a maximum of 10 images');
        return;
      }
      setImages(prev => [...prev, ...selected]);
      setImagePreviews(prev => [...prev, ...selected.map(f => URL.createObjectURL(f))]);
    }
  };

  const handleRemoveImage = (index: number) => {
    setImages(prev => prev.filter((_, i) => i !== index));
    setImagePreviews(prev => prev.filter((_, i) => i !== index));
  };

  // ── Highlights ────────────────────────────────────────────────────────────
  const handleAddHighlight = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && highlightInput.trim()) {
      e.preventDefault();
      if (highlights.length < 5 && !highlights.includes(highlightInput.trim())) {
        setHighlights(prev => [...prev, highlightInput.trim()]);
      }
      setHighlightInput('');
    }
  };

  // ── Completion derived from real state ────────────────────────────────────
  const completedSteps = useMemo(() => ({
    0: isStep1Complete(form, lookups),
    1: isStep2Complete(images),
    2: isStep3Complete(form),
    3: isStep4Complete(form),
    4: isStep5Complete(submitted),
  }), [form, images, submitted, lookups]);

  // ── Per-step errors (computed live from form state) ───────────────────────
  const step1Errors = useMemo(() => getStep1Errors(form, lookups), [form, lookups]);
  const step2Errors = useMemo(() => getStep2Errors(images), [images]);
  const step3Errors = useMemo(() => getStep3Errors(form), [form]);
  const step4Errors = useMemo(() => getStep4Errors(form), [form]);

  // ── Navigation ────────────────────────────────────────────────────────────
  const isCurrentStepComplete = completedSteps[currentStep as keyof typeof completedSteps];

  const goNext = () => {
    if (!isCurrentStepComplete) {
      setTouched(true); // reveal errors
      return;
    }
    setTouched(false); // reset touched for next step
    setCurrentStep(s => Math.min(s + 1, STEPS.length - 1));
  };

  const goBack = () => {
    setTouched(false);
    setCurrentStep(s => Math.max(s - 1, 0));
  };

  // When step changes, reset touched so errors don't pre-show
  const handleStepClick = (index: number) => {
    setTouched(false);
    setCurrentStep(index);
  };

  // ── Submit ────────────────────────────────────────────────────────────────
  const handleSubmit = async (status: 'APPROVED' | 'DRAFT') => {
    // Validate every step before saving, and jump to the first one with a problem.
    const order = [0, 1, 2, 3] as const;
    const firstIncomplete = order.find((i) => !completedSteps[i]);
    if (firstIncomplete !== undefined && status === 'APPROVED') {
      setCurrentStep(firstIncomplete);
      setTouched(true);
      return;
    }
    if (status === 'DRAFT' && (!completedSteps[0] || !completedSteps[2] || !completedSteps[3])) {
      const step = !completedSteps[0] ? 0 : !completedSteps[2] ? 2 : 3;
      setCurrentStep(step);
      setTouched(true);
      setSubmitError('A draft still needs seller, category, title, description, price, condition and location.');
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    try {
      const brandName = lookups.brands.find((b) => b.id === form.brand)?.name;
      const extra = [
        brandName || form.model ? `Brand/Model: ${[brandName, form.model].filter(Boolean).join(' ')}` : '',
        highlights.length > 0 ? `Highlights:\n${highlights.map((h) => `• ${h}`).join('\n')}` : '',
      ].filter(Boolean).join('\n\n');
      const res = await api.post('/admin/products', {
        sellerId: form.sellerId,
        categoryId: form.category,
        subcategoryId: form.subcategory || undefined,
        brandId: form.brand || undefined,
        title: form.title.trim(),
        description: extra ? `${form.description.trim()}\n\n${extra}` : form.description.trim(),
        condition: CONDITION_TO_ENUM[form.condition] || 'GOOD',
        price: form.price,
        currency: form.currency,
        negotiable: form.negotiable,
        quantity: form.availability === 'Out of Stock' ? 0 : 1,
        location: {
          country: form.locationCountry.trim() || 'India',
          state: form.locationState.trim(),
          city: form.locationCity.trim(),
        },
        status,
      });
      const created = res.data?.data?.data ?? res.data?.data;
      const productId = created?.id;
      let failedImages = 0;
      if (productId) {
        for (let i = 0; i < images.length; i++) {
          const fd = new FormData();
          fd.append('file', images[i]);
          fd.append('sortOrder', String(i));
          try {
            await api.post(`/products/${productId}/images/upload`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
          } catch {
            failedImages++;
          }
        }
      }
      setSubmitted(true);
      if (failedImages > 0) {
        alert(`Listing saved, but ${failedImages} image(s) failed to upload. You can add them by editing the listing.`);
      }
      router.push(status === 'DRAFT' ? '/listings?status=DRAFT' : '/listings');
    } catch (err: any) {
      const data = err?.response?.data;
      setSubmitError(
        (Array.isArray(data?.errors) && data.errors.join('. ')) ||
        (Array.isArray(data?.message) ? data.message.join('. ') : data?.message) ||
        'Could not save the listing.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  // ─── Step panels ────────────────────────────────────────────────────────────
  const renderStepContent = () => {
    switch (currentStep) {
      case 0: return <StepBasicInfo form={form} setField={setField} lookups={lookups} highlights={highlights} highlightInput={highlightInput} setHighlightInput={setHighlightInput} handleAddHighlight={handleAddHighlight} setHighlights={setHighlights} errors={step1Errors} touched={touched} />;
      case 1: return <StepImages images={images} imagePreviews={imagePreviews} onUpload={handleImageUpload} onRemove={handleRemoveImage} errors={step2Errors} touched={touched} />;
      case 2: return <StepPriceDetails form={form} setField={setField} errors={step3Errors} touched={touched} />;
      case 3: return <StepAdditionalInfo form={form} setField={setField} errors={step4Errors} touched={touched} />;
      case 4: return <StepPreview form={form} images={imagePreviews} highlights={highlights} lookups={lookups} />;
      default: return null;
    }
  };

  // ─── Render ────────────────────────────────────────────────────────────────
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, maxWidth: 1400, margin: '0 auto' }}>

      {/* Header */}
      <Box>
        <Typography variant="h5" sx={{ fontWeight: 700, mb: 0.5 }}>Add Listing</Typography>
        <Typography variant="body2" color="text.secondary">Dashboard &gt; Listings &gt; Add Listing</Typography>
      </Box>

      {/* Stepper Card */}
      <Card sx={{ p: 3, borderRadius: 2, boxShadow: '0px 2px 10px rgba(0,0,0,0.05)', border: '1px solid #e2e8f0', overflowX: 'auto' }}>
        <Stepper
          activeStep={currentStep}
          alternativeLabel
          sx={{
            '& .MuiStepConnector-line': { borderColor: '#e2e8f0' },
            '& .MuiStepConnector-root.Mui-completed .MuiStepConnector-line': { borderColor: '#2563eb' },
          }}
        >
          {STEPS.map((step, index) => {
            const isCompleted = completedSteps[index as keyof typeof completedSteps];
            const isActive = currentStep === index;
            return (
              <Step key={step.label} completed={isCompleted}>
                <StepLabel
                  icon={
                    <CustomStepIcon completed={isCompleted} active={isActive} stepNumber={index + 1} />
                  }
                  onClick={() => handleStepClick(index)}
                  sx={{ cursor: 'pointer' }}
                >
                  <Typography
                    variant="subtitle2"
                    sx={{ fontWeight: isActive ? 700 : 500, color: isActive ? '#1e293b' : isCompleted ? '#2563eb' : '#64748b' }}
                  >
                    {step.label}
                  </Typography>
                  <Typography variant="caption" sx={{ color: '#94a3b8' }}>{step.desc}</Typography>
                </StepLabel>
              </Step>
            );
          })}
        </Stepper>
      </Card>

      {/* Step Content */}
      <Card sx={{ p: 4, borderRadius: 2, boxShadow: '0px 2px 10px rgba(0,0,0,0.05)', border: '1px solid #e2e8f0' }}>
        {lookupsError && <Alert severity="warning" sx={{ mb: 3 }}>{lookupsError}</Alert>}
        {submitError && <Alert severity="error" sx={{ mb: 3 }}>{submitError}</Alert>}
        {renderStepContent()}

        <Divider sx={{ my: 4 }} />
        <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
          <Button
            variant="outlined"
            onClick={goBack}
            disabled={currentStep === 0}
            startIcon={<ArrowBack />}
            sx={{ borderRadius: 2, textTransform: 'none', borderColor: '#e2e8f0', color: '#64748b' }}
          >
            Back
          </Button>
          <Box sx={{ display: 'flex', gap: 2 }}>
            <Button
              variant="outlined"
              disabled={submitting}
              onClick={() => handleSubmit('DRAFT')}
              sx={{ borderRadius: 2, textTransform: 'none', borderColor: '#e2e8f0', color: '#334155' }}
            >
              Save as Draft
            </Button>
            {currentStep < STEPS.length - 1 ? (
              <Button
                variant="contained"
                disableElevation
                onClick={goNext}
                endIcon={<ArrowForward />}
                sx={{ borderRadius: 2, textTransform: 'none', bgcolor: '#2563eb', px: 3, '&:hover': { bgcolor: '#1d4ed8' } }}
              >
                Save & Continue
              </Button>
            ) : (
              <Button
                variant="contained"
                disableElevation
                onClick={() => handleSubmit('APPROVED')}
                disabled={submitting}
                startIcon={submitting ? <CircularProgress size={16} color="inherit" /> : undefined}
                sx={{ borderRadius: 2, textTransform: 'none', bgcolor: '#10b981', px: 3, '&:hover': { bgcolor: '#059669' } }}
              >
                {submitting ? 'Publishing…' : 'Publish Listing'}
              </Button>
            )}
          </Box>
        </Box>
      </Card>
    </Box>
  );
}

// ─── Step 1: Basic Information ────────────────────────────────────────────────
function StepBasicInfo({
  form, setField, lookups, highlights, highlightInput, setHighlightInput, handleAddHighlight, setHighlights, errors, touched,
}: {
  form: FormState;
  setField: <K extends keyof FormState>(key: K, val: FormState[K]) => void;
  lookups: Lookups;
  highlights: string[];
  highlightInput: string;
  setHighlightInput: (v: string) => void;
  handleAddHighlight: (e: React.KeyboardEvent) => void;
  setHighlights: React.Dispatch<React.SetStateAction<string[]>>;
  errors: ReturnType<typeof getStep1Errors>;
  touched: boolean;
}) {
  const rootCats = lookups.categories.filter((c) => !c.parentId);
  const subcatOptions = form.category ? childrenOf(lookups.categories, form.category) : [];
  // Brands linked to the chosen category / subcategory, plus brands with no category.
  const brandOptions = lookups.brands.filter(
    (b) => !b.categoryId || b.categoryId === form.category || (!!form.subcategory && b.categoryId === form.subcategory),
  );

  // Seller search (any active account can own a listing).
  const [sellerQuery, setSellerQuery] = useState('');
  const [sellerOpts, setSellerOpts] = useState<SellerOpt[]>([]);
  const [sellerLoading, setSellerLoading] = useState(false);
  useEffect(() => {
    const t = setTimeout(async () => {
      setSellerLoading(true);
      try {
        const res = await usersService.getAll({ take: 20, search: sellerQuery || undefined, status: 'ACTIVE' });
        const d = res.data?.data;
        const list: any[] = Array.isArray(d) ? d : Array.isArray(d?.data) ? d.data : [];
        setSellerOpts(
          list
            .filter((u) => !(u.roles || []).some((r: any) => ['ADMIN', 'SUPER_ADMIN'].includes(r.role?.name)))
            .map((u) => ({
              id: u.id,
              label: `${`${u.firstName || ''} ${u.lastName || ''}`.trim() || 'Unnamed'} · ${u.email || u.phone || ''}`,
            })),
        );
      } catch {
        setSellerOpts([]);
      } finally {
        setSellerLoading(false);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [sellerQuery]);

  return (
    <Box>
      <Typography variant="h6" sx={{ fontWeight: 700, mb: 0.5 }}>Basic Information</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 4 }}>Provide the basic details about your listing</Typography>

      <Grid container spacing={3}>
        <Grid size={{ xs: 12 }}>
          <Typography variant="body2" sx={{ fontWeight: 600, mb: 1 }}>Seller <span style={{ color: '#ef4444' }}>*</span></Typography>
          <Autocomplete
            size="small"
            options={sellerOpts}
            loading={sellerLoading}
            filterOptions={(x) => x}
            value={form.sellerId ? { id: form.sellerId, label: form.sellerLabel } : null}
            isOptionEqualToValue={(a, b) => a.id === b.id}
            onInputChange={(_, v, reason) => { if (reason === 'input') setSellerQuery(v); }}
            onChange={(_, v) => { setField('sellerId', v?.id || ''); setField('sellerLabel', v?.label || ''); }}
            renderInput={(params) => (
              <TextField
                {...params}
                placeholder="Search seller by name or email"
                error={touched && !!errors.sellerId}
                helperText={touched && errors.sellerId ? errors.sellerId : 'The listing will appear under this seller'}
              />
            )}
          />
        </Grid>

        <Grid size={{ xs: 12, sm: 6 }}>
          <Typography variant="body2" sx={{ fontWeight: 600, mb: 1 }}>Category <span style={{ color: '#ef4444' }}>*</span></Typography>
          <FormControl fullWidth size="small" error={touched && !!errors.category}>
            <Select
              value={form.category}
              displayEmpty
              onChange={e => { setField('category', e.target.value); setField('subcategory', ''); setField('brand', ''); }}
              sx={{ borderRadius: 2, bgcolor: '#f8fafc' }}
            >
              <MenuItem value=""><em>Select category</em></MenuItem>
              {rootCats.map(c => <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>)}
            </Select>
            {touched && errors.category && <FormHelperText>{errors.category}</FormHelperText>}
          </FormControl>
        </Grid>

        <Grid size={{ xs: 12, sm: 6 }}>
          <Typography variant="body2" sx={{ fontWeight: 600, mb: 1 }}>
            Subcategory {subcatOptions.length > 0 && <span style={{ color: '#ef4444' }}>*</span>}
          </Typography>
          <FormControl fullWidth size="small" disabled={!form.category || subcatOptions.length === 0} error={touched && !!errors.subcategory}>
            <Select
              value={form.subcategory}
              displayEmpty
              onChange={e => { setField('subcategory', e.target.value); setField('brand', ''); }}
              sx={{ borderRadius: 2, bgcolor: '#f8fafc' }}
            >
              <MenuItem value=""><em>{form.category && subcatOptions.length === 0 ? 'No subcategories' : 'Select subcategory'}</em></MenuItem>
              {subcatOptions.map(s => <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>)}
            </Select>
            {touched && errors.subcategory && <FormHelperText>{errors.subcategory}</FormHelperText>}
          </FormControl>
        </Grid>

        <Grid size={{ xs: 12, sm: 6 }}>
          <Typography variant="body2" sx={{ fontWeight: 600, mb: 1 }}>Brand</Typography>
          <FormControl fullWidth size="small" disabled={!form.category} error={touched && !!errors.brand}>
            <Select
              value={form.brand}
              displayEmpty
              onChange={e => setField('brand', e.target.value)}
              sx={{ borderRadius: 2, bgcolor: '#f8fafc' }}
            >
              <MenuItem value=""><em>{brandOptions.length === 0 ? 'No brands for this category' : 'Select brand (optional)'}</em></MenuItem>
              {brandOptions.map(b => <MenuItem key={b.id} value={b.id}>{b.name}</MenuItem>)}
            </Select>
            {touched && errors.brand && <FormHelperText>{errors.brand}</FormHelperText>}
          </FormControl>
        </Grid>

        <Grid size={{ xs: 12, sm: 6 }}>
          <Typography variant="body2" sx={{ fontWeight: 600, mb: 1 }}>Model</Typography>
          <TextField
            fullWidth size="small"
            value={form.model}
            onChange={e => setField('model', e.target.value)}
            placeholder="e.g. iPhone 13"
            sx={{ '& .MuiOutlinedInput-root': { borderRadius: 2, bgcolor: '#f8fafc' } }}
          />
        </Grid>

        <Grid size={{ xs: 12 }}>
          <Typography variant="body2" sx={{ fontWeight: 600, mb: 1 }}>Title <span style={{ color: '#ef4444' }}>*</span></Typography>
          <Box sx={{ position: 'relative' }}>
            <TextField
              fullWidth size="small"
              value={form.title}
              onChange={e => setField('title', e.target.value)}
              placeholder="Enter a descriptive title"
              slotProps={{ htmlInput: { maxLength: 100 } }}
              error={touched && !!errors.title}
              sx={{ '& .MuiOutlinedInput-root': { borderRadius: 2, bgcolor: '#f8fafc' } }}
            />
            <Typography variant="caption" sx={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }}>
              {form.title.length}/100
            </Typography>
          </Box>
          {touched && errors.title && <FormHelperText error>{errors.title}</FormHelperText>}
        </Grid>

        <Grid size={{ xs: 12 }}>
          <Typography variant="body2" sx={{ fontWeight: 600, mb: 1 }}>Description <span style={{ color: '#ef4444' }}>*</span></Typography>
          <Box sx={{ position: 'relative' }}>
            <TextField
              fullWidth multiline rows={5}
              value={form.description}
              onChange={e => setField('description', e.target.value)}
              placeholder="Describe the condition, features, and specifications..."
              slotProps={{ htmlInput: { maxLength: 1000 } }}
              error={touched && !!errors.description}
              sx={{ '& .MuiOutlinedInput-root': { borderRadius: 2, bgcolor: '#f8fafc' } }}
            />
            <Box sx={{ position: 'absolute', right: 10, bottom: 10, display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
              {form.description.length >= 20 && <CheckCircle sx={{ color: '#10b981', fontSize: 20, mb: 0.5 }} />}
              <Typography variant="caption" sx={{ color: '#94a3b8' }}>{form.description.length}/1000</Typography>
            </Box>
          </Box>
          {touched && errors.description && <FormHelperText error>{errors.description}</FormHelperText>}
        </Grid>

        <Grid size={{ xs: 12 }}>
          <Typography variant="body2" sx={{ fontWeight: 600, mb: 1 }}>Product Highlights</Typography>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>Add key features (Max 5)</Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 2 }}>
            {highlights.map((item, idx) => (
              <Chip key={idx} label={item} onDelete={() => setHighlights(prev => prev.filter(h => h !== item))} sx={{ borderRadius: 1.5, bgcolor: '#f1f5f9', color: '#334155', fontWeight: 500 }} deleteIcon={<Close sx={{ fontSize: 16 }} />} />
            ))}
          </Box>
          <TextField
            fullWidth size="small"
            placeholder="Add highlight and press Enter"
            value={highlightInput}
            onChange={e => setHighlightInput(e.target.value)}
            onKeyDown={handleAddHighlight}
            disabled={highlights.length >= 5}
            sx={{ '& .MuiOutlinedInput-root': { borderRadius: 2, bgcolor: '#f8fafc' } }}
          />
        </Grid>
      </Grid>
    </Box>
  );
}

// ─── Step 2: Images ───────────────────────────────────────────────────────────
function StepImages({ images, imagePreviews, onUpload, onRemove, errors, touched }: {
  images: File[];
  imagePreviews: string[];
  onUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRemove: (i: number) => void;
  errors: ReturnType<typeof getStep2Errors>;
  touched: boolean;
}) {
  return (
    <Box>
      <Typography variant="h6" sx={{ fontWeight: 700, mb: 0.5 }}>Upload Images</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 4 }}>Upload clear images of your product (Max 10 images, min 1 required)</Typography>

      <Box
        component="label"
        sx={{ border: '2px dashed #cbd5e1', borderRadius: 2, p: 6, display: 'flex', flexDirection: 'column', alignItems: 'center', bgcolor: '#f8fafc', mb: 3, cursor: 'pointer', transition: 'all 0.2s', '&:hover': { bgcolor: '#f1f5f9', borderColor: '#3b82f6' } }}
      >
        <input type="file" multiple accept="image/png, image/jpeg, image/webp" hidden onChange={onUpload} />
        <CloudUpload sx={{ fontSize: 48, color: '#3b82f6', mb: 1.5 }} />
        <Typography variant="body1" sx={{ fontWeight: 600, color: '#1e293b', mb: 0.5 }}>Click to upload or drag and drop</Typography>
        <Typography variant="body2" sx={{ color: '#94a3b8' }}>JPG, PNG or WEBP. Max size 5MB each.</Typography>
      </Box>

      {imagePreviews.length > 0 && (
        <Box sx={{ mb: 2 }}>
          <Typography variant="body2" sx={{ fontWeight: 600, mb: 1.5, color: '#334155' }}>Uploaded Images ({images.length}/10)</Typography>
          <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
            {imagePreviews.map((preview, idx) => (
              <Box key={idx} sx={{ position: 'relative', width: 80, height: 80, borderRadius: 2, border: '1px solid #e2e8f0', overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }}>
                <img src={preview} alt={`preview-${idx}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                <IconButton
                  size="small"
                  onClick={() => onRemove(idx)}
                  sx={{ position: 'absolute', top: 2, right: 2, bgcolor: 'rgba(255,255,255,0.9)', p: 0.3, '&:hover': { bgcolor: 'white' } }}
                >
                  <Close sx={{ fontSize: 14 }} />
                </IconButton>
              </Box>
            ))}
          </Box>
        </Box>
      )}

      {touched && errors.images && (
        <Box sx={{ mb: 2, p: 1.5, bgcolor: '#fef2f2', borderRadius: 1.5, border: '1px solid #fecaca' }}>
          <Typography variant="caption" color="error" sx={{ fontWeight: 600 }}>{errors.images}</Typography>
        </Box>
      )}

      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
        <Typography variant="caption" sx={{ fontWeight: 600, color: images.length >= 1 ? '#10b981' : '#64748b' }}>
          {images.length}/10 images uploaded {images.length >= 1 ? '✓ Minimum met' : '(at least 1 required)'}
        </Typography>
      </Box>
      <Box sx={{ width: '100%', height: 6, bgcolor: '#f1f5f9', borderRadius: 3, overflow: 'hidden' }}>
        <Box sx={{ width: `${(images.length / 10) * 100}%`, height: '100%', bgcolor: images.length >= 1 ? '#10b981' : '#cbd5e1', transition: 'width 0.3s ease' }} />
      </Box>
    </Box>
  );
}

// ─── Step 3: Price & Details ──────────────────────────────────────────────────
function StepPriceDetails({ form, setField, errors, touched }: {
  form: FormState;
  setField: <K extends keyof FormState>(key: K, val: FormState[K]) => void;
  errors: ReturnType<typeof getStep3Errors>;
  touched: boolean;
}) {
  return (
    <Box>
      <Typography variant="h6" sx={{ fontWeight: 700, mb: 0.5 }}>Price & Details</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 4 }}>Set the price and condition for your listing</Typography>

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, sm: 6 }}>
          <Typography variant="body2" sx={{ fontWeight: 600, mb: 1 }}>Price <span style={{ color: '#ef4444' }}>*</span></Typography>
          <TextField
            fullWidth size="small" type="number"
            value={form.price || ''}
            onChange={e => setField('price', parseFloat(e.target.value) || 0)}
            placeholder="Enter price"
            error={touched && !!errors.price}
            slotProps={{ input: { startAdornment: <Typography sx={{ mr: 1, color: '#64748b' }}>₹</Typography> } }}
            sx={{ '& .MuiOutlinedInput-root': { borderRadius: 2, bgcolor: '#f8fafc' } }}
          />
          {touched && errors.price && <Typography variant="caption" color="error" sx={{ mt: 0.5, display: 'block' }}>{errors.price}</Typography>}
        </Grid>

        <Grid size={{ xs: 12, sm: 6 }}>
          <Typography variant="body2" sx={{ fontWeight: 600, mb: 1 }}>Currency</Typography>
          <FormControl fullWidth size="small">
            <Select value={form.currency} onChange={e => setField('currency', e.target.value)} sx={{ borderRadius: 2, bgcolor: '#f8fafc' }}>
              <MenuItem value="INR">INR – Indian Rupee</MenuItem>
              <MenuItem value="USD">USD – US Dollar</MenuItem>
              <MenuItem value="EUR">EUR – Euro</MenuItem>
            </Select>
          </FormControl>
        </Grid>

        <Grid size={{ xs: 12 }}>
          <FormControlLabel
            control={<Switch checked={form.negotiable} onChange={e => setField('negotiable', e.target.checked)} color="primary" />}
            label={<Typography variant="body2" sx={{ fontWeight: 500 }}>Price is negotiable</Typography>}
          />
        </Grid>

        <Grid size={{ xs: 12 }}>
          <Typography variant="body2" sx={{ fontWeight: 600, mb: 1 }}>Condition <span style={{ color: '#ef4444' }}>*</span></Typography>
          <RadioGroup row value={form.condition} onChange={e => setField('condition', e.target.value)}>
            {['New', 'Like New', 'Good', 'Fair', 'Poor'].map(opt => (
              <Box
                key={opt}
                onClick={() => setField('condition', opt)}
                sx={{ border: form.condition === opt ? '1px solid #3b82f6' : '1px solid #e2e8f0', borderRadius: 2, px: 2, py: 1, mr: 1, mb: 1, bgcolor: form.condition === opt ? '#eff6ff' : 'transparent', display: 'flex', alignItems: 'center', cursor: 'pointer' }}
              >
                <Radio checked={form.condition === opt} size="small" sx={{ p: 0, mr: 1 }} />
                <Typography variant="body2" sx={{ fontWeight: form.condition === opt ? 600 : 500, color: form.condition === opt ? '#2563eb' : '#64748b' }}>{opt}</Typography>
              </Box>
            ))}
          </RadioGroup>
          {touched && errors.condition && <Typography variant="caption" color="error" sx={{ mt: 0.5, display: 'block' }}>{errors.condition}</Typography>}
        </Grid>

        <Grid size={{ xs: 12 }}>
          <Typography variant="body2" sx={{ fontWeight: 600, mb: 1 }}>Availability <span style={{ color: '#ef4444' }}>*</span></Typography>
          <RadioGroup row value={form.availability} onChange={e => setField('availability', e.target.value)}>
            {['In Stock', 'Out of Stock'].map(opt => (
              <Box
                key={opt}
                onClick={() => setField('availability', opt)}
                sx={{ border: form.availability === opt ? '1px solid #3b82f6' : '1px solid #e2e8f0', borderRadius: 2, px: 2, py: 1, mr: 1, bgcolor: form.availability === opt ? '#eff6ff' : 'transparent', display: 'flex', alignItems: 'center', cursor: 'pointer' }}
              >
                <Radio checked={form.availability === opt} size="small" sx={{ p: 0, mr: 1 }} />
                <Typography variant="body2" sx={{ fontWeight: form.availability === opt ? 600 : 500, color: form.availability === opt ? '#2563eb' : '#64748b' }}>{opt}</Typography>
              </Box>
            ))}
          </RadioGroup>
        </Grid>
      </Grid>
    </Box>
  );
}

// ─── Step 4: Additional Info ─────────────────────────────────────────────────────────
function StepAdditionalInfo({ form, setField, errors, touched }: {
  form: FormState;
  setField: <K extends keyof FormState>(key: K, val: FormState[K]) => void;
  errors: ReturnType<typeof getStep4Errors>;
  touched: boolean;
}) {
  return (
    <Box>
      <Typography variant="h6" sx={{ fontWeight: 700, mb: 0.5 }}>Additional Info</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 4 }}>Provide location and other listing details</Typography>

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, sm: 4 }}>
          <Typography variant="body2" sx={{ fontWeight: 600, mb: 1 }}>City <span style={{ color: '#ef4444' }}>*</span></Typography>
          <TextField
            fullWidth size="small"
            value={form.locationCity}
            onChange={e => setField('locationCity', e.target.value)}
            placeholder="e.g. Mumbai"
            error={touched && !!errors.locationCity}
            sx={{ '& .MuiOutlinedInput-root': { borderRadius: 2, bgcolor: '#f8fafc' } }}
          />
          {touched && errors.locationCity && <Typography variant="caption" color="error" sx={{ mt: 0.5, display: 'block' }}>{errors.locationCity}</Typography>}
        </Grid>

        <Grid size={{ xs: 12, sm: 4 }}>
          <Typography variant="body2" sx={{ fontWeight: 600, mb: 1 }}>State <span style={{ color: '#ef4444' }}>*</span></Typography>
          <TextField
            fullWidth size="small"
            value={form.locationState}
            onChange={e => setField('locationState', e.target.value)}
            placeholder="e.g. Maharashtra"
            error={touched && !!errors.locationState}
            sx={{ '& .MuiOutlinedInput-root': { borderRadius: 2, bgcolor: '#f8fafc' } }}
          />
          {touched && errors.locationState && <Typography variant="caption" color="error" sx={{ mt: 0.5, display: 'block' }}>{errors.locationState}</Typography>}
        </Grid>

        <Grid size={{ xs: 12, sm: 4 }}>
          <Typography variant="body2" sx={{ fontWeight: 600, mb: 1 }}>Country</Typography>
          <TextField
            fullWidth size="small"
            value={form.locationCountry}
            onChange={e => setField('locationCountry', e.target.value)}
            sx={{ '& .MuiOutlinedInput-root': { borderRadius: 2, bgcolor: '#f8fafc' } }}
          />
        </Grid>
      </Grid>
    </Box>
  );
}

// ─── Step 5: Preview ──────────────────────────────────────────────────────────
function StepPreview({ form, images, highlights, lookups }: { form: FormState; images: string[]; highlights: string[]; lookups: Lookups }) {
  const nameOf = (id: string) => lookups.categories.find((c) => c.id === id)?.name || '';
  const brandName = lookups.brands.find((b) => b.id === form.brand)?.name || '';
  return (
    <Box>
      <Typography variant="h6" sx={{ fontWeight: 700, mb: 0.5 }}>Review & Publish</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 4 }}>Review all details before publishing your listing</Typography>

      <Grid container spacing={3}>
        {images.length > 0 && (
          <Grid size={{ xs: 12 }}>
            <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
              {images.map((src, i) => (
                <Box key={i} sx={{ width: 80, height: 80, borderRadius: 2, overflow: 'hidden', border: '1px solid #e2e8f0' }}>
                  <img src={src} alt={`img-${i}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                </Box>
              ))}
            </Box>
          </Grid>
        )}

        {[
          { label: 'Seller', value: form.sellerLabel },
          { label: 'Title', value: form.title },
          { label: 'Category', value: [nameOf(form.category), nameOf(form.subcategory)].filter(Boolean).join(' › ') },
          { label: 'Brand', value: `${brandName}${form.model ? ` – ${form.model}` : ''}` },
          { label: 'Price', value: `${form.currency} ${form.price.toLocaleString()}${form.negotiable ? ' (Negotiable)' : ''}` },
          { label: 'Condition', value: form.condition },
          { label: 'Availability', value: form.availability },
          { label: 'Location', value: `${form.locationCity}, ${form.locationState}, ${form.locationCountry}` },
        ].map(row => (
          <Grid size={{ xs: 12, sm: 6 }} key={row.label}>
            <Typography variant="caption" sx={{ color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px', fontWeight: 600 }}>{row.label}</Typography>
            <Typography variant="body2" sx={{ fontWeight: 600, color: '#1e293b', mt: 0.5 }}>{row.value || '—'}</Typography>
          </Grid>
        ))}

        <Grid size={{ xs: 12 }}>
          <Typography variant="caption" sx={{ color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px', fontWeight: 600 }}>Description</Typography>
          <Typography variant="body2" sx={{ color: '#475569', mt: 1, p: 2, bgcolor: '#f8fafc', borderRadius: 2, border: '1px solid #e2e8f0', whiteSpace: 'pre-wrap' }}>{form.description}</Typography>
        </Grid>

        {highlights.length > 0 && (
          <Grid size={{ xs: 12 }}>
            <Typography variant="caption" sx={{ color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px', fontWeight: 600 }}>Highlights</Typography>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 1 }}>
              {highlights.map((h, i) => <Chip key={i} label={h} size="small" sx={{ bgcolor: '#f1f5f9' }} />)}
            </Box>
          </Grid>
        )}
      </Grid>
    </Box>
  );
}
