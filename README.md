
# 👁️ Reconocimiento Facial con JavaScript

Aplicación web desarrollada con **JavaScript y face-api.js** que permite detectar y analizar rostros mediante modelos de inteligencia artificial directamente desde el navegador.

El proyecto permite identificar rostros en imágenes o mediante la cámara del dispositivo, estimar edad y género, y reconocer diferentes expresiones faciales sin necesidad de realizar el procesamiento en un servidor.

Este proyecto forma parte de las sesiones prácticas de programación de **Café Virtual**.

## 🚀 Tecnologías utilizadas

- **JavaScript** - Lógica y procesamiento de la aplicación.
- **face-api.js** - Biblioteca para detección y análisis facial.
- **TensorFlow.js** - Motor de ejecución de modelos de aprendizaje automático utilizado por face-api.js.
- **HTML5** - Estructura de la aplicación.
- **CSS3** - Diseño y estilos de la interfaz.
- **WebRTC / MediaDevices API** - Acceso a la cámara del dispositivo.

## ✨ Características principales

- Detección de rostros en imágenes.
- Reconocimiento de múltiples rostros.
- Detección facial mediante cámara web.
- Estimación de edad.
- Estimación de género.
- Reconocimiento de expresiones faciales.
- Visualización de resultados mediante indicadores sobre los rostros detectados.
- Procesamiento directamente en el navegador.

## 🧠 Modelos de inteligencia artificial

La aplicación utiliza modelos de face-api.js para realizar diferentes tareas de análisis facial.

| Modelo | Funcionalidad |
|---|---|
| Tiny Face Detector | Detección de rostros. |
| Face Landmark 68 | Identificación de puntos de referencia faciales. |
| Face Recognition | Extracción de características faciales. |
| Age Gender | Estimación de edad y género. |
| Face Expression | Clasificación de expresiones faciales. |

## 😊 Expresiones faciales

El modelo permite identificar las siguientes expresiones:

- Happy (Felicidad).
- Sad (Tristeza).
- Angry (Enojo).
- Fearful (Miedo).
- Disgusted (Disgusto).
- Surprised (Sorpresa).
- Neutral (Neutral).

## ⚙️ Funcionamiento

1. El usuario selecciona una imagen o activa la cámara del dispositivo.
2. La aplicación carga los modelos de inteligencia artificial.
3. face-api.js analiza el contenido visual.
4. Se detectan los rostros presentes en la imagen.
5. Se procesan las características faciales para estimar edad, género y expresiones.
6. Los resultados se muestran visualmente sobre la imagen o video.

## 📁 Estructura del proyecto

```text
ReconocimientoFacial/
│
├── models/
│   ├── tiny_face_detector_model/
│   ├── face_landmark_68_model/
│   ├── face_recognition_model/
│   ├── age_gender_model/
│   └── face_expression_model/
│
├── css/
│
├── js/
│
├── images/
│
├── index.html
│
└── README.md
```

> La estructura es una referencia y puede variar dependiendo de la organización actual del repositorio.

## 🔧 Requisitos previos

- Navegador web moderno.
- Acceso a la cámara para utilizar la detección en tiempo real.
- Conexión a internet si los modelos o dependencias se cargan desde recursos externos.
- Servidor web local para ejecutar la aplicación.

## ▶️ Ejecución del proyecto

### 1. Clonar el repositorio

```bash
git clone https://github.com/fifty2795/ReconocimientoFacial.git
```

### 2. Acceder al directorio

```bash
cd ReconocimientoFacial
```

### 3. Ejecutar la aplicación

Abre el proyecto mediante un servidor web local, por ejemplo, utilizando la extensión Live Server de Visual Studio Code.

### 4. Probar la aplicación

- Selecciona una imagen para analizar.
- O habilita la cámara del dispositivo.
- Espera a que los modelos realicen el procesamiento.
- Visualiza los resultados del análisis facial.

**Nota:** Para acceder a la cámara, el navegador requiere un contexto seguro (HTTPS o localhost) y autorización del usuario.

## 🎯 Objetivo de aprendizaje

Este proyecto permite explorar conceptos relacionados con:

- Integración de inteligencia artificial en aplicaciones web.
- Uso de bibliotecas JavaScript de terceros.
- Detección y análisis de rostros.
- Carga y ejecución de modelos de aprendizaje automático.
- Manipulación de imágenes y video mediante JavaScript.
- Acceso a dispositivos multimedia desde el navegador.
- Procesamiento de información visual en tiempo real.

## ⚠️ Consideraciones

- Las estimaciones de edad, género y expresiones son resultados probabilísticos y pueden presentar errores.
- La detección facial no equivale a verificar la identidad de una persona.
- El acceso a la cámara requiere autorización explícita.
- Las imágenes y resultados deben utilizarse respetando la privacidad de las personas.

## ☕ Café Virtual

Proyecto desarrollado como parte de las sesiones prácticas de **Café Virtual**, una comunidad enfocada en compartir conocimientos, aprender nuevas tecnologías y construir proyectos reales.

**Aprende, programa y comparte.**

💻 ¡El conocimiento crece cuando se comparte!
