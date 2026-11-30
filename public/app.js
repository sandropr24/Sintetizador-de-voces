const texto = document.getElementById("texto")
const generar = document.getElementById("generar")
const mensaje = document.getElementById("mensaje")
const resultado = document.getElementById("resultado")
const audio = document.getElementById("audio")
const descargar = document.getElementById("descargar")

let urlAudio = null

generar.addEventListener("click", async () => {

  if (!texto.value.trim()) {
    mensaje.textContent = "Debes ingresar un texto"
    return
  }

  generar.disabled = true
  mensaje.textContent = "Generando audio..."
  audio.pause()
  resultado.hidden = true

  try {

    const respuesta = await fetch("/api/generar", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        texto: texto.value.trim()
      })
    })

    if (!respuesta.ok) {
      const datos = await respuesta.json()
      throw new Error(datos.error)
    }

    const archivo = await respuesta.blob()

    if (urlAudio) {
      URL.revokeObjectURL(urlAudio)
    }

    urlAudio = URL.createObjectURL(archivo)

    audio.src = urlAudio
    descargar.href = urlAudio

    resultado.hidden = false
    mensaje.textContent = "Audio generado correctamente"

  } catch (error) {

    mensaje.textContent = error.message

  } finally {

    generar.disabled = false

  }
})

const archivo = document.getElementById("archivo")
const transcribir = document.getElementById("transcribir")
const textoReconocido = document.getElementById("textoReconocido")
const mensajeTranscripcion = document.getElementById("mensajeTranscripcion")

transcribir.addEventListener("click", async () => {

  if (archivo.files.length === 0) {
    mensajeTranscripcion.textContent = "Selecciona un archivo WAV"
    return
  }

  if (archivo.files[0].size > 10 * 1024 * 1024) {
    mensajeTranscripcion.textContent = "El archivo no debe superar los 10 MB"
    return
  }

  const datos = new FormData()

  datos.append("audio", archivo.files[0])

  transcribir.disabled = true
  textoReconocido.value = ""
  mensajeTranscripcion.textContent = "Transcribiendo audio..."

  try {

    const respuesta = await fetch("/api/transcribir", {
      method: "POST",
      body: datos
    })

    const resultado = await respuesta.json()

    if (!respuesta.ok) {
      throw new Error(resultado.error)
    }

    textoReconocido.value = resultado.texto
    mensajeTranscripcion.textContent = "Audio transcrito correctamente"

  } catch (error) {

    mensajeTranscripcion.textContent = error.message

  } finally {

    transcribir.disabled = false

  }
})