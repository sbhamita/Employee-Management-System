const dataNode = document.querySelector('#dashboard-data');

if (dataNode && window.Chart) {
  const charts = JSON.parse(dataNode.textContent);
  const colors = ['#0f6e6e', '#1d4e89', '#c44900', '#5c4d7a', '#2a9d8f', '#8d6e63', '#3d5a80'];

  function showEmpty(box) {
    const canvas = box.querySelector('canvas');
    const message = box.querySelector('.chart-empty');
    if (canvas) {
      canvas.classList.add('d-none');
    }
    if (message) {
      message.classList.remove('d-none');
    }
  }

  function draw(name, config) {
    const box = document.querySelector(`[data-chart="${name}"]`);
    const chart = charts[name];

    if (!box || !chart) {
      return;
    }

    const caption = document.querySelector(`[data-chart-caption="${name}"]`);
    if (caption && chart.caption) {
      caption.textContent = chart.caption;
    }

    if (chart.empty) {
      showEmpty(box);
      return;
    }

    const canvas = box.querySelector('canvas');
    new window.Chart(canvas, config(chart));
  }

  Chart.defaults.font.family = '"Segoe UI", sans-serif';
  Chart.defaults.plugins.legend.position = 'bottom';

  draw('departments', (chart) => ({
    type: 'doughnut',
    data: {
      labels: chart.labels,
      datasets: [{ data: chart.values, backgroundColor: colors }]
    }
  }));

  draw('status', (chart) => ({
    type: 'doughnut',
    data: {
      labels: chart.labels,
      datasets: [{ data: chart.values, backgroundColor: ['#0f6e6e', '#94a3b8', '#1d4e89'] }]
    }
  }));

  draw('joining', (chart) => ({
    type: 'bar',
    data: {
      labels: chart.labels,
      datasets: [{ label: 'Joined', data: chart.values, backgroundColor: '#1d4e89' }]
    },
    options: {
      plugins: { legend: { display: false } },
      scales: { y: { beginAtZero: true, ticks: { precision: 0 } } }
    }
  }));

  draw('attendance', (chart) => ({
    type: 'bar',
    data: {
      labels: chart.labels,
      datasets: [{
        label: 'Records',
        data: chart.values,
        backgroundColor: ['#0f6e6e', '#b42318', '#b7791f']
      }]
    },
    options: {
      plugins: { legend: { display: false } },
      scales: { y: { beginAtZero: true, ticks: { precision: 0 } } }
    }
  }));
}
