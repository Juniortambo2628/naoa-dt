import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ThankYouChecklistModal from './ThankYouChecklistModal';

const guests = [
  { id: 1, name: 'Amina Confirmed', rsvp_status: 'confirmed', thank_you_sent_at: '2026-12-11T10:00:00Z', thank_you_via: 'email' },
  { id: 2, name: 'Brian Confirmed', rsvp_status: 'confirmed' },
  { id: 3, name: 'Carol Pending', rsvp_status: 'pending' },
  { id: 4, name: 'David Declined', rsvp_status: 'declined' },
  { id: 5, name: 'Esther NoReply' },
];

const open = () => render(
  <ThankYouChecklistModal isOpen onClose={vi.fn()} guests={guests} onThank={vi.fn()} onToggleThanked={vi.fn()} />,
);

describe('ThankYouChecklistModal', () => {
  it('lists only the guests who confirmed, and counts progress among them', () => {
    open();
    expect(screen.getByText('Amina Confirmed')).toBeInTheDocument();
    expect(screen.getByText('Brian Confirmed')).toBeInTheDocument();
    expect(screen.queryByText('Carol Pending')).toBeNull();
    expect(screen.queryByText('David Declined')).toBeNull();
    expect(screen.queryByText('Esther NoReply')).toBeNull();
    expect(screen.getByText(/1 of 2 thanked/)).toBeInTheDocument();
  });

  it('shows everyone once "Only confirmed guests" is unticked', () => {
    open();
    fireEvent.click(screen.getByLabelText('Only confirmed guests'));
    for (const g of guests) expect(screen.getByText(g.name)).toBeInTheDocument();
    expect(screen.getByText(/1 of 5 thanked/)).toBeInTheDocument();
  });
});
