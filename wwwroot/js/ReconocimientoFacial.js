//#region Constantes

const UI = {
    video: document.getElementById('video'),
    image: document.getElementById('imagePreview'),
    overlay: document.getElementById('overlay'),
    status: document.getElementById('status'),
    btnStart: document.getElementById('btnStart'),
    fileInput: document.getElementById('fileInput'),
    gesture: document.getElementById('gesture'),
    emotion: document.getElementById('emotion'),
    bbox: document.getElementById('bbox'),
    landmarks: document.getElementById('landmarks'),
    ageGender: document.getElementById('ageGender')
};

const MODEL_URL = 'https://cdn.jsdelivr.net/gh/cgarciagl/face-api.js@0.22.2/weights';

const THRESHOLDS = Object.freeze({
    SMILE: 0.7,
    MOUTH_OPEN: 0.32,
    EYE_CLOSED: 0.19    
});

// Emociones en español
const EMOTION_ES = Object.freeze({
    neutral: 'Neutral',
    happy: 'Feliz',
    sad: 'Triste',
    angry: 'Enojado',
    fearful: 'Temeroso',
    disgusted: 'Disgustado',
    surprised: 'Sorprendido'
});

//#endregion

//#region Variables

let ctx; // Variable para dibujar encima del video o la imagen en el canvas.
let currentMode = 'idle'; // Inicializa currentMode en modo Reposo o Inactivo
let detectLoopHandle = null; // Sirve para cancelar o reiniciar el requestAnimationFrame cuando cambias de estado en tu aplicación.

//#endregion

//#region Eventos

UI.btnStart.addEventListener('click', startCameraMode);
UI.fileInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];

    // Valida si se selecciono un archivo
    if (!file) return;

    // Inicia en Modo Imagen
    await startImageMode(file);
});

//#endregion

//#region Carga modelos

// Cargar Modelos
async function loadModels() {
    UI.status.textContent = 'Modelos: cargando…';
    await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
        faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL), //68 landmarks                     
        faceapi.nets.faceExpressionNet.loadFromUri(MODEL_URL), //emociones
        faceapi.nets.ageGenderNet.loadFromUri(MODEL_URL), //edad y género 
        faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL) //más preciso en fotos
    ]);
    UI.status.textContent = 'Modelos: OK';
    UI.status.classList.add('ok');
}

//#endregion

//#region Funciones

//Dibuja el contador de caras en la esquina superior izquierda del canvas
function drawFaceCountBadge(count) {
    const text = `${count} cara${count === 1 ? '' : 's'}`;
    ctx.font = '13px system-ui';
    const w = Math.max(90, ctx.measureText(text).width + 14);
    const h = 22;
    const x = 10, y = 10;

    ctx.fillStyle = '#0b0f12cc';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#e5e7eb';
    ctx.fillText(text, x + 7, y + 15);
}

//Formatea edad y género en español
function formatAgeGenderES(age, gender, prob) {
    if (age == null || gender == null) return '';
    const generoES = gender === 'male' ? 'Hombre' : 'Mujer';
    const edadAprox = Math.round(age);
    const p = typeof prob === 'number' ? ` (${prob.toFixed(2)})` : '';
    return `${generoES} ~${edadAprox}${p}`;
}

// Ajusta canvas 
function fitCanvasTo(el) {
    UI.overlay.width = el.videoWidth || el.naturalWidth || el.clientWidth;
    UI.overlay.height = el.videoHeight || el.naturalHeight || el.clientHeight;
    ctx = UI.overlay.getContext('2d');
}

//Ordena detecciones de arriba-abajo y luego izquierda-derecha
function sortDetectionsTopLeft(dets) {
    const rowH = 40; // tolerancia para agrupar filas; ajusta según tamaño de rostros
    return dets
        .slice()
        .sort((a, b) => {
            const ay = a.detection.box.y, by = b.detection.box.y;
            if (Math.abs(ay - by) > rowH) return ay - by; // filas
            return a.detection.box.x - b.detection.box.x; // columnas
        });
}

//#endregion

//#region Funciones Camara

async function startCameraMode() {
    try {
        UI.image.style.display = 'none';
        UI.video.style.display = '';
        UI.video.style.objectFit = 'cover';
        UI.image.style.objectFit = 'contain';
        UI.overlay.style.background = 'transparent';

        resetUI();
        cancelAnimationFrame(detectLoopHandle);
        stopCamera();

        const stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
            audio: false
        });

        UI.video.srcObject = stream;
        await UI.video.play();

        fitCanvasTo(UI.video);
        currentMode = 'camera';
        detectLoop();
    } catch (err) {
        UI.status.textContent = 'No se pudo acceder a la cámara';
        UI.status.classList.add('warn');
        console.error(err);
    }
}

function stopCamera() {
    const stream = UI.video.srcObject;
    if (stream && typeof stream.getTracks === 'function') {
        stream.getTracks().forEach(t => t.stop());
    }
    UI.video.srcObject = null;
}

//#endregion

//#region Funciones Deteccion de rostro

//Detecta 1 rostro (cámara) con Tiny
async function detectOnceVideo() {
    const options = tinyOptions({ size: 320, score: 0.5 });

    //const result = await faceapi
    //    .detectSingleFace(UI.video, options)        
    //    .withFaceExpressions()    

    const result = await faceapi
        .detectSingleFace(UI.video, options)
        .withFaceLandmarks()
        .withFaceExpressions()
        .withAgeAndGender();

    clearOverlay();

    if (result) {
        const { age, gender, genderProbability } = result;
        const ageGenderText = formatAgeGenderES(age, gender, genderProbability);
        drawDetection(result, [ageGenderText]);
        updateSidebarSingle(result);
    } else {
        resetUI();
    }
}

//EAR para determinar ojos cerrados
function eyeAspectRatio(pts) {
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    return (dist(pts[1], pts[5]) + dist(pts[2], pts[4])) / (2 * dist(pts[0], pts[3]));
}

//Apertura de boca (proporción vertical/horizontal)
function mouthOpenRatio(mouthPts) {
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const vertical = dist(mouthPts[14], mouthPts[18]);
    const horizontal = dist(mouthPts[12], mouthPts[16]);
    return vertical / horizontal;
}

//Gesto desde landmarks + expresiones
function inferGesture(landmarks, expressions) {
    const leftEyeIdxs = [36, 37, 38, 39, 40, 41];
    const rightEyeIdxs = [42, 43, 44, 45, 46, 47];
    const mouthIdxs = [48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67];

    const lEye = leftEyeIdxs.map(i => landmarks[i]);
    const rEye = rightEyeIdxs.map(i => landmarks[i]);
    const mouth = mouthIdxs.map(i => landmarks[i]);

    const lEAR = eyeAspectRatio(lEye);
    const rEAR = eyeAspectRatio(rEye);
    const mouthRatio = mouthOpenRatio(mouth);

    const smiling = (expressions.happy ?? 0) >= THRESHOLDS.SMILE;
    const leftClosed = lEAR < THRESHOLDS.EYE_CLOSED;
    const rightClosed = rEAR < THRESHOLDS.EYE_CLOSED;
    const mouthOpen = mouthRatio > THRESHOLDS.MOUTH_OPEN;

    if (smiling && !leftClosed && !rightClosed) return '😊 Sonrisa';
    if (leftClosed && !rightClosed) return '😉 Guiño (ojo izquierdo)';
    if (rightClosed && !leftClosed) return '😉 Guiño (ojo derecho)';
    if (mouthOpen) return '😮 Boca abierta';
    if (leftClosed && rightClosed) return '😴 Ojos cerrados';
    return '—';
}

//Emoción dominante en español
function dominantEmotionES(expressions) {
    const entries = Object.entries(expressions ?? {});
    if (!entries.length) return '—';
    const [emo, prob] = entries.reduce((a, b) => (b[1] > a[1] ? b : a));
    const label = EMOTION_ES[emo] ?? emo;
    return `${label} (${prob.toFixed(2)})`;
}

//Dibuja un rostro: bbox, índice, landmarks y etiquetas (NO limpia)
function drawDetection(detection, extraLines = [], indexLabel = null) {
    const { x, y, width, height } = detection.detection.box;

    // bbox
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#72c6ff';
    ctx.strokeRect(x, y, width, height);

    // índice (badge) opcional
    if (indexLabel != null) {
        const badge = `#${indexLabel}`;
        ctx.font = '12px system-ui';
        const w = Math.max(22, ctx.measureText(badge).width + 10);
        const h = 18;
        ctx.fillStyle = '#0b0f12cc';
        ctx.fillRect(x, y - 22 - h, w, h);
        ctx.fillStyle = '#e5e7eb';
        ctx.fillText(badge, x + 5, y - 22 - 4);
    }

    // landmarks
    ctx.fillStyle = '#ffe082';
    detection.landmarks.positions.forEach(p => {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 1.8, 0, Math.PI * 2);
        ctx.fill();
    });

    // etiquetas (edad/género + “face-api.js”)
    const lines = ['face-api.js', ...extraLines.filter(Boolean)];
    const labelHeight = 18;
    ctx.font = '12px system-ui';
    lines.forEach((text, i) => {
        ctx.fillStyle = '#0b0f12cc';
        ctx.fillRect(
            x,
            y - 22 - (i * labelHeight),
            Math.max(160, ctx.measureText(text).width + 12),
            18
        );
        ctx.fillStyle = '#e5e7eb';
        ctx.fillText(text, x + 6, y - 9 - (i * labelHeight));
    });
}

//#endregion

//#region funciones auxiliares

//Panel lateral: single (cámara)
function updateSidebarSingle(r) {
    const { x, y, width, height } = r.detection.box;
    UI.bbox.textContent = JSON.stringify(
        { x: Math.round(x), y: Math.round(y), w: Math.round(width), h: Math.round(height) },
        null, 2
    );

    const pts = r.landmarks.positions.slice(0, 10).map(p => ({ x: Math.round(p.x), y: Math.round(p.y) }));
    UI.landmarks.textContent = JSON.stringify(pts, null, 2);

    const gesture = inferGesture(r.landmarks.positions, r.expressions);
    const emotion = dominantEmotionES(r.expressions);
    const { age, gender, genderProbability } = r;
    const ageGender = formatAgeGenderES(age, gender, genderProbability);

    UI.gesture.textContent = gesture || '—';
    UI.emotion.textContent = emotion || '—';
    UI.ageGender.textContent = ageGender || '—';
}

//Detectores y opciones
function tinyOptions({ size = 416, score = 0.5 } = {}) {
    return new faceapi.TinyFaceDetectorOptions({ inputSize: size, scoreThreshold: score });
}
function ssdOptions({ minConfidence = 0.2, maxResults = 50 } = {}) {
    return new faceapi.SsdMobilenetv1Options({ minConfidence, maxResults });
}

//Loop para cámara (repite frames)
async function detectLoop() {
    if (currentMode !== 'camera') return;
    await detectOnceVideo();
    detectLoopHandle = requestAnimationFrame(detectLoop); //Mantener la deteccion en tiempo real de la camara
}

//#endregion

//#region Modo Imagen

//Modo imagen (múltiples rostros)
async function startImageMode(file) {
    try {

        showLoader();

        cancelAnimationFrame(detectLoopHandle);
        stopCamera();

        const url = URL.createObjectURL(file);
        UI.image.onload = async () => {
            try {
                UI.video.style.display = 'none';
                UI.image.style.display = '';
                UI.image.style.objectFit = 'contain';
                UI.video.style.objectFit = 'cover';
                UI.overlay.style.background = 'transparent';

                fitCanvasTo(UI.image);
                currentMode = 'image';
                resetUI();

                await detectAllInImage();

                hideLoader();

            } finally {
                URL.revokeObjectURL(url);
            }
        };
        UI.image.src = url;
    } catch (err) {
        UI.status.textContent = 'No se pudo procesar la imagen';
        UI.status.classList.add('warn');
        console.error(err);
    }
}

//Detecta N rostros (imagen)
async function detectAllInImage() {
    clearOverlay();

    // 1) Detectar (SSD preferido; fallback Tiny)
    let results = await faceapi
        .detectAllFaces(UI.image, ssdOptions({ minConfidence: 0.18, maxResults: 100 }))
        .withFaceLandmarks()
        .withFaceExpressions()
        .withAgeAndGender();

    if (!results || results.length === 0) {
        results = await faceapi
            .detectAllFaces(UI.image, tinyOptions({ size: 736, score: 0.3 }))
            .withFaceLandmarks()
            .withFaceExpressions()
            .withAgeAndGender();
    }

    if (!results || results.length === 0) {
        resetUI();
        return;
    }

    // 2) Ordenar para que el índice coincida con lo que ves
    const ordered = sortDetectionsTopLeft(results);

    // 3) Dibujar contador y cada cara con índice
    drawFaceCountBadge(ordered.length);

    ordered.forEach((r, idx) => {
        const { age, gender, genderProbability } = r;
        const ageGenderText = formatAgeGenderES(age, gender, genderProbability);
        drawDetection(r, [ageGenderText], idx + 1); // índice visible en el canvas
    });

    // 4) Actualizar panel con el mismo orden e índice
    UI.gesture.textContent = `${ordered.length} rostro(s) detectado(s)`;
    UI.emotion.textContent = '—';
    UI.ageGender.textContent = '—';

    const summaries = ordered.map((r, idx) => {
        const { x, y, width, height } = r.detection.box;
        return {
            id: idx + 1, // 👈 mismo índice que el canvas
            bbox: { x: Math.round(x), y: Math.round(y), w: Math.round(width), h: Math.round(height) },
            gesture: inferGesture(r.landmarks.positions, r.expressions),
            emotion: dominantEmotionES(r.expressions),
            ageGender: formatAgeGenderES(r.age, r.gender, r.genderProbability)
        };
    });
    UI.bbox.textContent = JSON.stringify(summaries, null, 2);

    const lm = ordered.map(r =>
        r.landmarks.positions.slice(0, 10).map(p => ({ x: Math.round(p.x), y: Math.round(p.y) }))
    );
    UI.landmarks.textContent = JSON.stringify(lm, null, 2);
}

//#endregion

//#region GIF Loader

function showLoader() {
    document.getElementById('loader').style.display = 'flex';
}

function hideLoader() {
    document.getElementById('loader').style.display = 'none';
}

//#endregion

//#region Limpiar UI

//Sirve para limpiar el canvas
function clearOverlay() {
    ctx.clearRect(0, 0, UI.overlay.width, UI.overlay.height);
}

//Limpia panel y overlay
function resetUI() {
    ctx && ctx.clearRect(0, 0, UI.overlay.width, UI.overlay.height);
    UI.gesture.textContent = '—';
    UI.emotion.textContent = '—';
    UI.ageGender.textContent = '—';
    UI.bbox.textContent = '—';
    UI.landmarks.textContent = '—';
}

//#endregion

//#region Inicialización

async function init() {
    try {
        await loadModels();
        UI.btnStart.disabled = false;
        UI.status.textContent = 'Listo';
        fitCanvasTo(UI.video);
    } catch (err) {
        UI.status.textContent = 'Error cargando modelos';
        UI.status.classList.add('warn');
        console.error(err);
    }
}

//#endregion

// Inicia
init();
