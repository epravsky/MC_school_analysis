const statusMessage = document.querySelector('#map-status');
const selection = document.querySelector('#selection');
const options = document.querySelector('#options');
const empty = { type: 'FeatureCollection', features: [] };
const radii = [200, 500, 700];
const opacity = { 200: 0.45, 500: 0.24, 700: 0.12 };

function addBuffers(map, id, data, color) {
  map.addSource(id, { type: 'geojson', data });
  for (const radius of [...radii].reverse()) {
    const filter = ['==', ['get', 'radius'], radius];
    map.addLayer({
      id: `${id}-${radius}-fill`,
      type: 'fill',
      source: id,
      filter,
      paint: { 'fill-color': color, 'fill-opacity': opacity[radius] },
    });
    map.addLayer({
      id: `${id}-${radius}-outline`,
      type: 'line',
      source: id,
      filter,
      paint: { 'line-color': color, 'line-opacity': 0.38, 'line-width': 1 },
    });
  }
}

function addDots(map, id, data, paint) {
  map.addSource(id, { type: 'geojson', data });
  map.addLayer({ id, type: 'circle', source: id, paint });
}

function addCandidates(map, candidates) {
  let selected = null;
  const controls = candidates.map(candidate => {
    const label = `Вариант ${candidate.number}`;
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.setAttribute('aria-pressed', 'false');
    options.append(button);

    const marker = document.createElement('button');
    marker.type = 'button';
    marker.className = 'candidate-marker';
    marker.textContent = candidate.number;
    new maplibregl.Marker({ element: marker })
      .setLngLat(candidate.coordinates)
      .addTo(map);
    marker.setAttribute('aria-label', label);
    marker.setAttribute('aria-pressed', 'false');

    const choose = () => select(selected === candidate.number ? null : candidate);
    marker.addEventListener('click', choose);
    button.addEventListener('click', choose);
    return { candidate, button, marker };
  });

  function select(candidate) {
    selected = candidate?.number ?? null;
    map.getSource('candidate-buffers').setData(candidate?.buffers ?? empty);
    for (const control of controls) {
      const active = String(control.candidate.number === selected);
      control.button.setAttribute('aria-pressed', active);
      control.marker.setAttribute('aria-pressed', active);
    }
    selection.textContent = candidate
      ? `Жилые дома вне существующих зон, которые охватит вариант ${selected}: ${radii.map(
        (radius, index) => `${radius} м — ${candidate.homes[index]}`
      ).join(', ')}.`
      : 'Выберите точку на карте или вариант из списка.';
  }
}

async function start() {
  if (!window.maplibregl) throw new Error('MapLibre did not load');
  const response = await fetch('map-data.json');
  if (!response.ok) throw new Error(`Map data HTTP ${response.status}`);
  const data = await response.json();
  const style = 'https://tiles.openfreemap.org/styles/positron';
  const map = new maplibregl.Map({
    container: 'map',
    style,
    bounds: data.bounds,
    fitBoundsOptions: { padding: 24, maxZoom: 15 },
    maxZoom: 19,
    renderWorldCopies: false,
    scrollZoom: false,
    dragRotate: false,
    touchPitch: false,
  });
  map.touchZoomRotate.disableRotation();
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
  map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left');

  const waiting = window.setTimeout(() => {
    statusMessage.textContent = 'Подложка загружается дольше обычного.';
  }, 10000);
  map.on('error', event => {
    if (map.getStyle()?.layers?.length) return;
    console.error(event.error);
    statusMessage.textContent = 'Не удалось загрузить подложку OpenFreeMap Positron.';
  });
  map.once('style.load', () => {
    window.clearTimeout(waiting);
    addBuffers(map, 'school-buffers', data.schoolBuffers, '#002a97');
    addBuffers(map, 'candidate-buffers', empty, '#d6001c');
    addDots(map, 'uncovered-homes', data.uncoveredHomes, {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 2, 16, 4],
      'circle-color': '#50596c',
      'circle-stroke-color': '#ffffff',
      'circle-stroke-width': 0.8,
    });
    addDots(map, 'school-centroids', data.schools, {
      'circle-radius': 6,
      'circle-color': '#001a72',
      'circle-stroke-color': '#ffffff',
      'circle-stroke-width': 2,
    });
    addCandidates(map, data.candidates);
    statusMessage.hidden = true;
  });
}

start().catch(error => {
  console.error(error);
  statusMessage.textContent = 'Карта недоступна. Попробуйте обновить страницу.';
});
