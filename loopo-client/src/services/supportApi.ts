import { apiClient, ApiResponse } from './apiClient';

export type TicketStatus = 'OPEN' | 'IN_PROGRESS' | 'WAITING_FOR_USER' | 'RESOLVED' | 'CLOSED';

export interface SupportTicketSummary {
  id: string;
  ticketNumber: string;
  subject: string;
  category: string;
  status: TicketStatus;
  priority: string;
  lastReplyAt: string;
  createdAt: string;
  _count?: { messages: number };
}

export interface SupportTicketMessage {
  id: string;
  senderType: 'USER' | 'AGENT' | 'SYSTEM';
  senderName: string;
  message: string;
  createdAt: string;
}

export interface SupportTicketDetail extends SupportTicketSummary {
  messages: SupportTicketMessage[];
}

export const supportApi = {
  createTicket(payload: { subject: string; message: string; category?: string; relatedProductName?: string }): Promise<ApiResponse<SupportTicketDetail>> {
    return apiClient.post<SupportTicketDetail>('/support/tickets', payload);
  },
  getMyTickets(): Promise<ApiResponse<SupportTicketSummary[]>> {
    return apiClient.get<SupportTicketSummary[]>('/support/tickets');
  },
  getTicket(id: string): Promise<ApiResponse<SupportTicketDetail>> {
    return apiClient.get<SupportTicketDetail>(`/support/tickets/${encodeURIComponent(id)}`);
  },
  reply(id: string, message: string): Promise<ApiResponse<SupportTicketMessage>> {
    return apiClient.post<SupportTicketMessage>(`/support/tickets/${encodeURIComponent(id)}/reply`, { message });
  },
};

export const TICKET_STATUS_LABEL: Record<TicketStatus, string> = {
  OPEN: 'Open',
  IN_PROGRESS: 'In progress',
  WAITING_FOR_USER: 'Awaiting your reply',
  RESOLVED: 'Resolved',
  CLOSED: 'Closed',
};
