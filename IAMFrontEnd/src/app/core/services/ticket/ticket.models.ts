import { SeatInfo, ShowResponse } from '../show/show.models';

export interface TicketResponseDTO {
  ticketId: string;
  bookingId: string;
  seatId: string;
  qrCode: string;
  status: string;
  price: number;
  issuedAt: string | null;
  usedAt: string | null;
  seat?: SeatInfo | null;
  show?: ShowResponse | null;
}

export interface TicketListResponse {
  tickets: TicketResponseDTO[];
}
