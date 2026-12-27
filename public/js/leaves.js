(function () {
  const form = document.querySelector('#leaveModalForm');
  const title = document.querySelector('#leaveFormTitle');
  const submit = form ? form.querySelector('[data-modal-submit]') : null;
  const reviewForm = document.querySelector('#leaveReviewForm');
  let currentLeaveId = '';

  function detailItem(label, value) {
    return `<div><dt>${label}</dt><dd>${window.EmsModal.text(value)}</dd></div>`;
  }

  function openCreate() {
    window.EmsModal.resetForm(form);
    form.action = '/admin/leaves';
    title.textContent = 'Add leave';
    submit.textContent = 'Submit request';
    window.EmsModal.open('leaveFormModal');
  }

  async function openEdit(id) {
    window.EmsModal.setLoading('leaveFormModal', true);
    window.EmsModal.open('leaveFormModal');

    try {
      const payload = await window.EmsModal.fetchJson(`/admin/leaves/${id}`);
      const record = payload.record;
      if (record.status !== 'Pending') {
        throw new Error('Only pending leave requests can be edited.');
      }

      window.EmsModal.resetForm(form);
      form.action = `/admin/leaves/${record.id}/update`;
      title.textContent = 'Edit leave';
      submit.textContent = 'Save changes';
      window.EmsModal.fillForm(form, {
        employee_id: record.employee_id,
        leave_type: record.leave_type,
        start_date: window.EmsModal.dateValue(record.start_date),
        end_date: window.EmsModal.dateValue(record.end_date),
        reason: record.reason
      });
    } catch (error) {
      window.EmsForm.showErrors(form, {}, error.message);
    } finally {
      window.EmsModal.setLoading('leaveFormModal', false);
    }
  }

  async function openView(id) {
    currentLeaveId = String(id);
    window.EmsModal.setLoading('leaveViewModal', true);
    window.EmsModal.open('leaveViewModal');

    try {
      const payload = await window.EmsModal.fetchJson(`/admin/leaves/${id}`);
      const record = payload.record;
      document.querySelector('#leaveViewTitle').textContent = `${record.first_name} ${record.last_name}`;
      document.querySelector('#leaveViewDetails').innerHTML = [
        detailItem('Employee', `${record.first_name} ${record.last_name}`),
        detailItem('Employee ID', record.employee_code),
        detailItem('Department', record.department_name),
        detailItem('Designation', record.designation_name),
        detailItem('Leave type', record.leave_type),
        detailItem('Start date', window.EmsModal.dateValue(record.start_date)),
        detailItem('End date', window.EmsModal.dateValue(record.end_date)),
        detailItem('Total leave days', record.total_days),
        detailItem('Reason', record.reason),
        detailItem('Current status', record.status),
        detailItem('Approval remarks', record.admin_remarks),
        detailItem('Reviewer', record.reviewer_name),
        detailItem('Review timestamp', record.reviewed_at)
      ].join('');

      const pending = record.status === 'Pending';
      document.querySelector('#leaveViewApprove').hidden = !pending;
      document.querySelector('#leaveViewReject').hidden = !pending;
    } catch (error) {
      document.querySelector('#leaveViewDetails').innerHTML = `<div class="form-span"><dd>${error.message}</dd></div>`;
    } finally {
      window.EmsModal.setLoading('leaveViewModal', false);
    }
  }

  function openReview(decision) {
    if (!currentLeaveId || !reviewForm) {
      return;
    }

    window.EmsModal.close('leaveViewModal');
    window.EmsModal.resetForm(reviewForm);
    const approve = decision === 'approve';
    reviewForm.action = `/admin/leaves/${currentLeaveId}/${approve ? 'approve' : 'reject'}`;
    document.querySelector('#leaveReviewTitle').textContent = approve ? 'Approve leave request' : 'Reject leave request';
    document.querySelector('#leaveReviewMessage').textContent = approve
      ? 'Approve this leave request? Attendance will be marked for the leave dates.'
      : 'Reject this leave request? A rejection reason is required.';
    document.querySelector('#leaveReviewRemarksLabel').textContent = approve ? 'Approval remarks' : 'Rejection reason';
    document.querySelector('#leaveReviewSubmit').textContent = approve ? 'Approve' : 'Reject';
    document.querySelector('#leave_admin_remarks').required = !approve;
    window.EmsModal.open('leaveReviewModal');
  }

  document.querySelectorAll('[data-leave-create]').forEach((button) => {
    button.addEventListener('click', openCreate);
  });
  document.querySelectorAll('[data-leave-edit]').forEach((button) => {
    button.addEventListener('click', () => openEdit(button.getAttribute('data-leave-edit')));
  });
  document.querySelectorAll('[data-leave-view]').forEach((button) => {
    button.addEventListener('click', () => openView(button.getAttribute('data-leave-view')));
  });

  const approveButton = document.querySelector('#leaveViewApprove');
  const rejectButton = document.querySelector('#leaveViewReject');
  if (approveButton) {
    approveButton.addEventListener('click', () => openReview('approve'));
  }
  if (rejectButton) {
    rejectButton.addEventListener('click', () => openReview('reject'));
  }

  if (form) {
    window.EmsModal.bindForm(form, 'leaveFormModal');
  }
  if (reviewForm) {
    window.EmsModal.bindForm(reviewForm, 'leaveReviewModal');
  }

  if (new URLSearchParams(window.location.search).get('modal') === 'create') {
    openCreate();
  }
})();
