import { Body, Controller, Get, Param, Post, Request, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../shared/common/guards/jwt-auth.guard';
import { SupportService } from '../services/support.service';
import { CreateTicketDto, UserReplyTicketDto } from '../dto/support.dto';

/** Support tickets for the logged-in buyer/seller (website + mobile app).
 * Tickets created here show up in the admin portal's Support Tickets page. */
@ApiTags('Support Tickets')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('support/tickets')
export class SupportController {
  constructor(private readonly supportService: SupportService) {}

  @Post()
  @ApiOperation({ summary: 'Open a new support ticket' })
  async create(@Request() req: any, @Body() dto: CreateTicketDto) {
    const ticket = await this.supportService.createUserTicket(req.user.id, dto);
    return { message: 'Support ticket created', data: ticket };
  }

  @Get()
  @ApiOperation({ summary: 'List my support tickets' })
  async list(@Request() req: any) {
    const tickets = await this.supportService.listUserTickets(req.user.id);
    return { message: 'Support tickets retrieved', data: tickets };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get one of my support tickets with its messages' })
  async get(@Request() req: any, @Param('id') id: string) {
    const ticket = await this.supportService.getUserTicket(req.user.id, id);
    return { message: 'Support ticket retrieved', data: ticket };
  }

  @Post(':id/reply')
  @ApiOperation({ summary: 'Reply to one of my support tickets' })
  async reply(@Request() req: any, @Param('id') id: string, @Body() dto: UserReplyTicketDto) {
    const message = await this.supportService.userReply(req.user.id, id, dto);
    return { message: 'Reply sent', data: message };
  }
}
