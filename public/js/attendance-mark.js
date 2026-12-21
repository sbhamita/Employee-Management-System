const markAll = document.querySelector('#mark-all');

if (markAll) {
  markAll.addEventListener('change', () => {
    document.querySelectorAll('[data-mark]').forEach((box) => {
      box.checked = markAll.checked;
    });
  });
}

document.querySelectorAll('[data-attendance-row]').forEach((row) => {
  const status = row.querySelector('[data-status]');
  const checkIn = row.querySelector('[data-in]');
  const checkOut = row.querySelector('[data-out]');

  if (!status || !checkIn || !checkOut) {
    return;
  }

  const box = row.querySelector('[data-mark]');
  const sync = () => {
    const selected = Boolean(box && box.checked);
    const needsTime = status.value === 'Present' || status.value === 'Half Day';
    checkIn.required = selected && needsTime;
  };

  status.addEventListener('change', sync);
  if (box) {
    box.addEventListener('change', sync);
  }
  sync();
});
