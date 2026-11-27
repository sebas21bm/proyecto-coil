/* =========================================================
   NeuroEval - Módulo AVD
   Interacciones del prototipo semifuncional (sin backend).
   Las respuestas se guardan solo durante la sesión del navegador
   (sessionStorage) para poder revisar y volver al formulario.
   ========================================================= */

const STORE = 'neuroeval:';

const store = {
    get(key, fallback = null) {
        try {
            const value = sessionStorage.getItem(STORE + key);
            return value === null ? fallback : JSON.parse(value);
        } catch (error) {
            return fallback;
        }
    },
    set(key, value) {
        try { sessionStorage.setItem(STORE + key, JSON.stringify(value)); } catch (error) { /* sin almacenamiento */ }
    }
};

const params = new URLSearchParams(window.location.search);

/* --- 1. TOAST: mensaje breve de respuesta --- */
let toastTimer;

// La región de estado existe desde que carga la página: si se crea en el mismo
// momento que el mensaje, los lectores de pantalla no lo anuncian (WCAG 4.1.3).
const toast = document.createElement('div');
toast.className = 'toast';
toast.setAttribute('role', 'status');
document.body.appendChild(toast);

function showToast(message) {
    toast.textContent = message;
    toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 5000);
}

/* --- 2. OPCIONES AÚN NO DISPONIBLES --- */
// Las tarjetas fuera del alcance del módulo AVD avisan en lugar de llevar a un enlace roto.
document.querySelectorAll('[data-coming-soon]').forEach((card) => {
    card.setAttribute('aria-disabled', 'true');
    card.insertAdjacentHTML('beforeend', '<span class="sr-only">. Disponible próximamente</span>');
});

document.addEventListener('click', (event) => {
    const card = event.target.closest('[data-coming-soon]');
    if (!card) return;
    event.preventDefault();
    showToast(`"${card.dataset.comingSoon}" estará disponible en una siguiente versión.`);
});

/* --- 3. BUSCADOR: filtra las tarjetas de una lista --- */
// Ignora mayúsculas y acentos ("lesion" encuentra "Lesión").
const normalize = (text) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

function filterList(list) {
    const query = normalize(list.dataset.query || '');
    let visible = 0;

    list.querySelectorAll('.card-button').forEach((card) => {
        const matches = normalize(card.textContent).includes(query);
        card.hidden = !matches;
        if (matches) visible++;
    });

    const empty = document.querySelector(`[data-empty-for="${list.id}"]`);
    if (empty) empty.classList.toggle('is-visible', visible === 0);

    const status = document.querySelector(`[data-status-for="${list.id}"]`);
    if (status) {
        status.textContent = !query ? ''
            : visible === 0 ? (empty ? empty.textContent : 'Sin resultados')
            : `${visible} ${visible === 1 ? 'resultado' : 'resultados'}`;
    }
}

document.querySelectorAll('[data-search]').forEach((input) => {
    const list = document.getElementById(input.dataset.search);
    if (!list) return;
    const status = document.createElement('p');
    status.className = 'sr-only';
    status.setAttribute('role', 'status');
    status.dataset.statusFor = list.id;
    list.after(status);
    input.addEventListener('input', () => {
        list.dataset.query = input.value;
        filterList(list);
    });
});

/* --- 4. NAVEGACIÓN: recordar de dónde viene la persona --- */
// Lesión de origen (encefálica o medular) para la pantalla compartida de AVD instrumentales.
const LESIONS = {
    encefalica: { name: 'Lesión encefálica adquirida', href: 'lesion-encefalica.html', menu: 'menu-avd.html' },
    medular: { name: 'Lesión medular', href: 'lesion-medular.html', menu: 'menu-avd-medular.html' }
};

if (document.body.dataset.lesion) store.set('lesion', document.body.dataset.lesion);

const lesion = LESIONS[store.get('lesion', 'encefalica')] || LESIONS.encefalica;
document.querySelectorAll('[data-lesion-link]').forEach((link) => {
    link.textContent = lesion.name;
    link.href = lesion.href;
});
document.querySelectorAll('[data-menu-link]').forEach((link) => { link.href = lesion.menu; });

// Última lista de instrumentos visitada (para "Volver" y "Volver a instrumentos").
const currentPage = window.location.pathname.split('/').pop();
if (document.body.hasAttribute('data-instrument-list')) store.set('lastList', currentPage);

const lastList = store.get('lastList');
if (lastList) document.querySelectorAll('[data-back-list]').forEach((link) => { link.href = lastList; });

/* --- 5. VENTANAS SUPERPUESTAS (abrir / cerrar) --- */
// Accesibilidad (ACC-01 y ACC-02):
// - Cerrada, la ventana es "inert": sus controles no reciben el foco del teclado
//   mientras está oculta para las tecnologías de asistencia.
// - Abierta, el contenido de fondo se vuelve "inert" y el foco queda confinado
//   en la ventana (Tab y Shift+Tab circulan dentro de ella).
// - Al cerrar, el foco regresa al botón que la abrió.
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

let lastFocus = null;
let activeOverlay = null;

const setInert = (element, value) => {
    element.inert = value;
    element.toggleAttribute('inert', value);
};

// Todo lo que está fuera de la ventana abierta (pantalla principal, avisos, etc.)
const backgroundOf = (overlay) => [...document.body.children]
    .filter((el) => el !== overlay && el.tagName !== 'SCRIPT' && !el.classList.contains('toast'));

document.querySelectorAll('.overlay').forEach((overlay) => {
    overlay.setAttribute('aria-hidden', 'true');
    setInert(overlay, true);
});

function openModal(id) {
    const overlay = document.getElementById(id);
    if (!overlay || overlay === activeOverlay) return;
    lastFocus = document.activeElement;
    activeOverlay = overlay;
    setInert(overlay, false);
    overlay.setAttribute('aria-hidden', 'false');
    overlay.classList.add('is-open');
    backgroundOf(overlay).forEach((el) => setInert(el, true));
    const first = overlay.querySelector('[data-close]') || overlay.querySelector(FOCUSABLE);
    if (first) first.focus();
}

function closeModal(overlay) {
    if (!overlay || !overlay.classList.contains('is-open')) return;
    overlay.classList.remove('is-open');
    overlay.setAttribute('aria-hidden', 'true');
    setInert(overlay, true);
    backgroundOf(overlay).forEach((el) => setInert(el, false));
    activeOverlay = null;
    if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
    lastFocus = null;
}

// Confinamiento del foco dentro de la ventana activa
function trapFocus(event) {
    const dialog = activeOverlay.querySelector('[role="dialog"]') || activeOverlay;
    const items = [...dialog.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null);
    if (!items.length) {
        event.preventDefault();
        return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    const inside = dialog.contains(document.activeElement);
    if (event.shiftKey && (document.activeElement === first || !inside)) {
        event.preventDefault();
        last.focus();
    } else if (!event.shiftKey && (document.activeElement === last || !inside)) {
        event.preventDefault();
        first.focus();
    }
}

document.addEventListener('click', (event) => {
    const opener = event.target.closest('[data-open]');
    if (opener) {
        openModal(opener.dataset.open);
        return;
    }
    const closer = event.target.closest('[data-close]');
    if (closer) {
        closeModal(closer.closest('.overlay'));
        return;
    }
    // Clic en el fondo semitransparente cierra la ventana
    if (event.target.classList.contains('overlay')) closeModal(event.target);
});

document.addEventListener('keydown', (event) => {
    if (!activeOverlay) return;
    if (event.key === 'Escape') {
        event.preventDefault();
        closeModal(activeOverlay);
    } else if (event.key === 'Tab') {
        trapFocus(event);
    }
});

/* --- 6. FORMULARIO CONTINUO DE LAS ESCALAS --- */
const answersKey = (scale) => `respuestas:${scale}`;

function getAnswers(scale) {
    return store.get(answersKey(scale), {});
}

function missingItems(scaleKey, answers) {
    return SCALES[scaleKey].items.map((_, i) => i).filter((i) => answers[i] === undefined);
}

function initForm() {
    const form = document.querySelector('form[data-scale]');
    if (!form || typeof SCALES === 'undefined') return;

    const scaleKey = form.dataset.scale;
    const scale = SCALES[scaleKey];
    const answers = getAnswers(scaleKey);

    // 1) Restaurar respuestas guardadas ("Tus respuestas se conservan")
    Object.entries(answers).forEach(([index, value]) => {
        const input = form.querySelector(`input[name="item-${index}"][value="${value}"]`);
        if (input) input.checked = true;
    });

    // 2) Guardar cada selección
    form.addEventListener('change', (event) => {
        const input = event.target;
        if (!input.name || !input.name.startsWith('item-')) return;
        const index = input.name.replace('item-', '');
        answers[index] = Number(input.value);
        store.set(answersKey(scaleKey), answers);
        const card = input.closest('.item-card');
        card.classList.remove('is-missing');
        const msg = card.querySelector('.item-missing-msg');
        if (msg) msg.remove();
    });

    // 3) Si viene de "Volver a mis respuestas", marcar los ítems pendientes
    if (params.get('revisar') === 'faltantes') {
        const missing = missingItems(scaleKey, answers);
        missing.forEach((i) => {
            const card = document.getElementById(`item-${i}`);
            card.classList.add('is-missing');
            card.querySelector('.item-desc').insertAdjacentHTML('afterend', '<p class="item-missing-msg">Falta responder este ítem</p>');
        });
        if (missing.length) {
            const first = document.getElementById(`item-${missing[0]}`);
            setTimeout(() => {
                first.scrollIntoView({ behavior: 'smooth', block: 'center' });
                first.querySelector('input[type="radio"]').focus({ preventScroll: true });
            }, 150);
            showToast(`Faltan ${missing.length} ${missing.length === 1 ? 'ítem' : 'ítems'} por responder`);
        }
    }

    // 4) Botón de información: abre el detalle del ítem con sus criterios
    form.addEventListener('click', (event) => {
        const btn = event.target.closest('.btn-info');
        if (!btn) return;
        const item = scale.items[btn.dataset.item];
        const selected = answers[btn.dataset.item];
        const modal = document.getElementById('modal-detalle');
        // El contenido se genera al abrir, así no quedan encabezados vacíos en la página
        modal.querySelector('.detail-body').innerHTML = `
            <h2 class="detail-title" id="detalle-titulo">${item.name}</h2>
            <p class="detail-desc">${item.desc}</p>
            <h3 class="detail-subtitle">Criterios de puntuación</h3>
            <ul class="criteria-list">${item.criteria.map((c) => `
                <li class="criterion${c.points === selected ? ' is-current' : ''}">
                    <div class="criterion-head">
                        <strong>${c.label}</strong>
                        <span class="points">${c.points} ${c.points === 1 ? 'punto' : 'puntos'}</span>
                    </div>
                    <p>${c.text}</p>
                </li>`).join('')}
            </ul>`;
        modal.querySelector('[role="dialog"]').setAttribute('aria-labelledby', 'detalle-titulo');
        openModal('modal-detalle');
    });

    // 5) Calcular puntuación: valida que todos los ítems tengan respuesta
    form.addEventListener('submit', (event) => {
        event.preventDefault();
        const missing = missingItems(scaleKey, answers);
        window.location.href = missing.length ? `validacion.html?escala=${scaleKey}` : scale.result;
    });
}

/* --- 7. VALIDACIÓN · FALTAN RESPUESTAS --- */
function initValidation() {
    const links = document.querySelectorAll('[data-return-form]');
    const scaleKey = params.get('escala');
    if (!links.length || typeof SCALES === 'undefined' || !SCALES[scaleKey]) return;
    links.forEach((link) => { link.href = `${SCALES[scaleKey].form}?revisar=faltantes`; });
}

/* --- 8. RESULTADO DE LA EVALUACIÓN --- */
function initResult() {
    const screen = document.querySelector('[data-result]');
    if (!screen || typeof SCALES === 'undefined') return;

    const scaleKey = screen.dataset.result;
    const scale = SCALES[scaleKey];
    const answers = getAnswers(scaleKey);

    // Sin respuestas completas no hay resultado: se envía a la validación
    if (missingItems(scaleKey, answers).length) {
        window.location.replace(`validacion.html?escala=${scaleKey}`);
        return;
    }

    const sum = (from, to) => scale.items.slice(from, to).reduce((acc, _, i) => acc + answers[from + i], 0);
    const total = sum(0, scale.items.length);
    screen.querySelector('[data-total]').textContent = total;

    // Índice de Barthel: nivel de dependencia según los rangos de interpretación
    if (scale.levels) {
        const level = scale.levels.find((l) => total >= l.min && total <= l.max);
        screen.querySelector('[data-level]').textContent = level ? level.label : '—';
        document.querySelectorAll('.range-list .criterion').forEach((row) => {
            row.classList.toggle('is-current', total >= Number(row.dataset.min) && total <= Number(row.dataset.max));
        });
    }

    // SCIM III: subtotales por dominio
    if (scale.domains) {
        scale.domains.forEach((d) => {
            screen.querySelector(`[data-subtotal="${d.key}"]`).textContent = sum(d.from, d.to);
        });
    }
}

initForm();
initValidation();
initResult();
