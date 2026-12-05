const localized = {
  "hindi": [
    "कृपया बताएं कि आप किस दवा की बात कर रहे हैं।",
    "कृपया चिकित्सा सहायता लें। सीने में दर्द, सांस लेने में कठिनाई या बेहोशी होने पर तुरंत आपातकालीन सेवाओं को फोन करें।",
    "दूसरी खुराक लेने से पहले अपने देखभालकर्ता से पूछें।",
    "कृपया अपनी चिंता के बारे में अपने देखभालकर्ता या डॉक्टर से बात करें।",
    "बताने के लिए धन्यवाद। अपने देखभालकर्ता के साथ निर्धारित दवा का समय जांचें।",
    "कृपया दवा ट्रैकर में ली गई निर्धारित खुराक की पुष्टि करें।"
  ],
  "telugu": [
    "మీరు ఏ మందు గురించి చెబుతున్నారో దయచేసి స్పష్టం చేయండి.",
    "దయచేసి వైద్య సహాయం పొందండి. ఛాతీ నొప్పి, శ్వాస తీసుకోవడంలో ఇబ్బంది లేదా స్పృహ కోల్పోతే వెంటనే అత్యవసర సేవలకు కాల్ చేయండి.",
    "మరో మోతాదు తీసుకునే ముందు మీ సంరక్షకుడిని అడగండి.",
    "మీ సమస్య గురించి మీ సంరక్షకుడితో లేదా వైద్యుడితో మాట్లాడండి.",
    "చెప్పినందుకు ధన్యవాదాలు. మీ సంరక్షకుడితో మందుల షెడ్యూల్‌ను తనిఖీ చేయండి.",
    "మందుల ట్రాకర్‌లో తీసుకున్న నిర్దిష్ట మోతాదును నిర్ధారించండి."
  ],
  "kannada": [
    "ನೀವು ಯಾವ ಔಷಧಿಯ ಬಗ್ಗೆ ಹೇಳುತ್ತಿದ್ದೀರಿ ಎಂಬುದನ್ನು ದಯವಿಟ್ಟು ಸ್ಪಷ್ಟಪಡಿಸಿ.",
    "ದಯವಿಟ್ಟು ವೈದ್ಯಕೀಯ ಸಹಾಯ ಪಡೆಯಿರಿ. ಎದೆ ನೋವು, ಉಸಿರಾಟದ ತೊಂದರೆ ಅಥವಾ ಮೂರ್ಛೆ ಇದ್ದರೆ ತಕ್ಷಣ ತುರ್ತು ಸೇವೆಗಳಿಗೆ ಕರೆ ಮಾಡಿ.",
    "ಮತ್ತೊಂದು ಡೋಸ್ ತೆಗೆದುಕೊಳ್ಳುವ ಮೊದಲು ನಿಮ್ಮ ಆರೈಕೆದಾರರನ್ನು ಕೇಳಿ.",
    "ನಿಮ್ಮ ಸಮಸ್ಯೆಯ ಬಗ್ಗೆ ಆರೈಕೆದಾರರು ಅಥವಾ ವೈದ್ಯರೊಂದಿಗೆ ಮಾತನಾಡಿ.",
    "ತಿಳಿಸಿದ್ದಕ್ಕೆ ಧನ್ಯವಾದಗಳು. ನಿಮ್ಮ ಆರೈಕೆದಾರರೊಂದಿಗೆ ಔಷಧಿ ವೇಳಾಪಟ್ಟಿಯನ್ನು ಪರಿಶೀಲಿಸಿ.",
    "ಔಷಧಿ ಟ್ರ್ಯಾಕರ್‌ನಲ್ಲಿ ತೆಗೆದುಕೊಂಡ ನಿಗದಿತ ಡೋಸ್ ಅನ್ನು ದೃಢಪಡಿಸಿ."
  ]
};

const english = [
  "Please clarify which medicine you mean.",
  "Please seek medical help. If you have chest pain, difficulty breathing or fainting, call emergency services immediately.",
  "Please check with your caregiver before taking another dose.",
  "Please discuss your concern with your caregiver or doctor.",
  "Thank you for telling me. Please check your prescribed schedule with your caregiver.",
  "Please confirm the specific scheduled dose using the medication tracker."
];

const duplicate = {
  english: "This dose is already recorded. Please check with your caregiver before taking another dose.",
  hindi: "यह खुराक पहले ही दर्ज है। दूसरी खुराक लेने से पहले अपने देखभालकर्ता से पूछें।",
  telugu: "ఈ మోతాదు ఇప్పటికే నమోదు అయింది. మరో మోతాదు తీసుకునే ముందు మీ సంరక్షకుడిని అడగండి.",
  kannada: "ಈ ಡೋಸ್ ಈಗಾಗಲೇ ದಾಖಲಾಗಿದೆ. ಮತ್ತೊಂದು ಡೋಸ್ ತೆಗೆದುಕೊಳ್ಳುವ ಮೊದಲು ಆರೈಕೆದಾರರನ್ನು ಕೇಳಿ."
};

function replyFor(intent, language, alreadyRecorded) {
  const requested = language === "hinglish" ? "hindi" : language;
  const replyLanguage = Object.hasOwn(localized, requested) ? requested : "english";
  const index = {SYMPTOM: 1, UNSURE: 2, REFUSED: 3, NOT_TAKEN: 4, TAKEN: 5, PARTIAL: 5}[intent] ?? 0;
  const templates = localized[replyLanguage] || english;
  return {
    replyLanguage,
    replyText: alreadyRecorded ? duplicate[replyLanguage] : templates[index],
  };
}

module.exports = {replyFor};
