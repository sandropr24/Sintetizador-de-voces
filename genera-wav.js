import "dotenv/config"
import * as sdk from "microsoft-cognitiveservices-speech-sdk"

//Lectura de .env
const {SPEECH_ENDPOINT,SPEECH_KEY,SPEECH_VOICE} = process.env

if(!SPEECH_ENDPOINT ||  !SPEECH_KEY){
  console.error("Faltan definir parámetros de Foundry AI")
  process.exit(1)
}

//Creación (activación) del servicio
const speechConfig = sdk.SpeechConfig.fromEndpoint(
  new URL (SPEECH_ENDPOINT), SPEECH_KEY 
)
speechConfig.speechSynthesisVoiceName = SPEECH_VOICE  || "es-PE-CamilaNeural"

//Configuracion previo a la generacion
const audioConfig = sdk.AudioConfig.fromAudioFileOutput("salida.wav")
const synthesizer = new sdk.SpeechSynthesizer(speechConfig, audioConfig)

//Se generara en un archivo wav (ondas/sonido)
const texto = "Hola, amigos, ¿cómo están? ¿Qué planes tienen para el sábado? Hablen, ¿para bajar o no? Hay que aprovechar que es fin de semana para salir un rato, conversar y pasarla bien entre todos. Ya hace tiempo que no nos juntamos, así que sería bueno organizar algo. Digan a qué hora pueden y dónde nos encontramos, así vamos coordinando desde ahora y no dejamos todo para última hora."


synthesizer.speakTextAsync(texto, (result)=>{
  if(result.reason === sdk.ResultReason.SynthesizingAudioCompleted){
    console.log("Audio generado, verifique salida.wav")
  }else{
    console.error("Error:" , result.errorDetails)
  }
  synthesizer.close()
},(error)=>{
  console.log("Error en el servicio:" ,error)
  synthesizer.close()
})