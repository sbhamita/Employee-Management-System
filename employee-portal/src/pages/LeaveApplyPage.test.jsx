import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import LeaveApplyPage from './LeaveApplyPage.jsx';

describe('LeaveApplyPage', () => {
  it('rejects an end date before the start date', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <LeaveApplyPage />
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText('Start date'), '2026-12-20');
    await user.type(screen.getByLabelText('End date'), '2026-12-18');
    await user.type(screen.getByLabelText('Reason'), 'Family trip');
    await user.click(screen.getByRole('button', { name: 'Submit application' }));
    expect(await screen.findByText('End date cannot precede start date')).toBeInTheDocument();
  });
});
