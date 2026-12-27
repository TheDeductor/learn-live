import type { NoteArt } from "@/components/StickyNote";
import { bandForClass, type BandId } from "./bands";
import type { LangCode } from "./langs";
import { fitSubject, subjectsForClass, type SubjectId } from "./subjects";

export type Example = { subject: SubjectId; art: NoteArt; text: Record<LangCode, string> };
const ex = (subject: SubjectId, art: NoteArt, en: string, hi: string, te: string, ta: string): Example => ({
  subject,
  art,
  text: { "en-IN": en, "hi-IN": hi, "te-IN": te, "ta-IN": ta },
});

export const EXAMPLES_SHOWN = 3;

/** Starter doubts that suit the class. Every subject on a class's timetable has at least three. */
export const EXAMPLES: Record<BandId, Example[]> = {
  primary: [
    ex("maths", "fraction", "What is 1/2 + 1/4?", "1/2 + 1/4 कितना होता है?", "1/2 + 1/4 ఎంత?", "1/2 + 1/4 எவ்வளவு?"),
    ex("maths", "clock", "How do I read a clock?", "घड़ी में समय कैसे देखते हैं?", "గడియారంలో సమయం ఎలా చూడాలి?", "கடிகாரத்தில் நேரம் எப்படி பார்ப்பது?"),
    ex("maths", "array", "Why is 3 × 4 the same as 4 × 3?", "3 × 4 और 4 × 3 बराबर क्यों हैं?", "3 × 4, 4 × 3 ఎందుకు సమానం?", "3 × 4, 4 × 3 ஏன் சமம்?"),
    ex("world", "plant", "Why do plants need sunlight?", "पौधों को धूप क्यों चाहिए?", "మొక్కలకు సూర్యకాంతి ఎందుకు కావాలి?", "தாவரங்களுக்கு சூரிய ஒளி ஏன் தேவை?"),
    ex("world", "rain", "How does rain form?", "बारिश कैसे होती है?", "వర్షం ఎలా పడుతుంది?", "மழை எப்படி பெய்கிறது?"),
    ex("world", "fish", "How do fish breathe?", "मछली साँस कैसे लेती है?", "చేపలు ఎలా ఊపిరి పీల్చుకుంటాయి?", "மீன்கள் எப்படி சுவாசிக்கின்றன?"),
    ex("world", "moon", "Why does the Moon change shape?", "चाँद का आकार क्यों बदलता है?", "చంద్రుని ఆకారం ఎందుకు మారుతుంది?", "நிலவின் வடிவம் ஏன் மாறுகிறது?"),
    ex("world", "magnet", "What does a magnet pull?", "चुंबक किसे खींचता है?", "అయస్కాంతం వేటిని ఆకర్షిస్తుంది?", "காந்தம் எதை ஈர்க்கும்?"),
    ex("english", "abc", "What is a noun?", "Noun क्या होता है?", "Noun అంటే ఏమిటి?", "Noun என்றால் என்ன?"),
    ex("english", "apple", "When do we use a and an?", "a और an कब लगाते हैं?", "a, an ఎప్పుడు వాడాలి?", "a, an எப்போது பயன்படுத்த வேண்டும்?"),
    ex("english", "sun", "How do I use was and were?", "was और were कब लगाते हैं?", "was, were ఎప్పుడు వాడాలి?", "was, were எப்போது பயன்படுத்த வேண்டும்?"),
  ],
  middle: [
    ex("maths", "coin", "What is a percentage?", "प्रतिशत क्या होता है?", "శాతం అంటే ఏమిటి?", "சதவீதம் என்றால் என்ன?"),
    ex("maths", "triangle", "Why do a triangle's angles add up to 180°?", "त्रिभुज के कोणों का योग 180° क्यों होता है?", "త్రిభుజ కోణాల మొత్తం 180° ఎందుకు?", "முக்கோணத்தின் கோணங்களின் கூடுதல் ஏன் 180°?"),
    ex("maths", "thermometer", "How do negative numbers work?", "ऋणात्मक संख्याएँ कैसे काम करती हैं?", "రుణ సంఖ్యలు ఎలా పనిచేస్తాయి?", "குறை எண்கள் எப்படி செயல்படுகின்றன?"),
    ex("science", "leaf", "How does photosynthesis work?", "प्रकाश संश्लेषण कैसे होता है?", "కిరణజన్య సంయోగక్రియ ఎలా జరుగుతుంది?", "ஒளிச்சேர்க்கை எப்படி நடக்கிறது?"),
    ex("science", "bulb", "How does a bulb light up?", "बल्ब कैसे जलता है?", "బల్బు ఎలా వెలుగుతుంది?", "பல்பு எப்படி எரிகிறது?"),
    ex("science", "earth", "Why do we have day and night?", "दिन और रात क्यों होते हैं?", "పగలు, రాత్రి ఎందుకు వస్తాయి?", "பகல், இரவு ஏன் வருகின்றன?"),
    ex("science", "heart", "How does the heart pump blood?", "हृदय रक्त कैसे पंप करता है?", "గుండె రక్తాన్ని ఎలా పంపు చేస్తుంది?", "இதயம் இரத்தத்தை எப்படி செலுத்துகிறது?"),
    ex("science", "ball", "Why does a rolling ball stop?", "लुढ़कती गेंद क्यों रुक जाती है?", "దొర్లే బంతి ఎందుకు ఆగిపోతుంది?", "உருளும் பந்து ஏன் நின்றுவிடுகிறது?"),
    ex("science", "steam", "How does water turn into vapour?", "पानी भाप कैसे बनता है?", "నీరు ఆవిరిగా ఎలా మారుతుంది?", "நீர் எப்படி ஆவியாகிறது?"),
    ex("social", "mountain", "How do mountains form?", "पहाड़ कैसे बनते हैं?", "పర్వతాలు ఎలా ఏర్పడతాయి?", "மலைகள் எப்படி உருவாகின்றன?"),
    ex("social", "person", "How does an election work?", "चुनाव कैसे होता है?", "ఎన్నికలు ఎలా జరుగుతాయి?", "தேர்தல் எப்படி நடக்கிறது?"),
    ex("social", "river", "Why did early cities grow near rivers?", "पुराने शहर नदियों के पास क्यों बसे?", "ప్రాచీన నగరాలు నదుల దగ్గర ఎందుకు వెలిశాయి?", "பழங்கால நகரங்கள் ஆறுகளின் அருகே ஏன் உருவாயின?"),
    ex("english", "flower", "What is an adjective?", "Adjective क्या होता है?", "Adjective అంటే ఏమిటి?", "Adjective என்றால் என்ன?"),
    ex("english", "abc", "When do I use has and have?", "has और have कब लगाते हैं?", "has, have ఎప్పుడు వాడాలి?", "has, have எப்போது பயன்படுத்த வேண்டும்?"),
    ex("english", "ball", "What is passive voice?", "Passive voice क्या होता है?", "Passive voice అంటే ఏమిటి?", "Passive voice என்றால் என்ன?"),
  ],
  senior: [
    ex("maths", "triangle", "Why does Pythagoras' theorem work?", "पाइथागोरस प्रमेय क्यों सही है?", "పైథాగరస్ సిద్ధాంతం ఎందుకు పనిచేస్తుంది?", "பிதாகரஸ் தேற்றம் ஏன் சரியாகிறது?"),
    ex("maths", "slope", "What does the slope of a line tell us?", "रेखा की ढाल क्या बताती है?", "రేఖ వాలు ఏమి చెబుతుంది?", "கோட்டின் சாய்வு எதைக் காட்டுகிறது?"),
    ex("maths", "cube", "How do we find probability?", "प्रायिकता कैसे निकालते हैं?", "సంభావ్యతను ఎలా కనుగొంటాం?", "நிகழ்தகவை எப்படி கண்டுபிடிப்பது?"),
    ex("physics", "battery", "What is Ohm's law?", "ओम का नियम क्या है?", "ఓమ్ నియమం అంటే ఏమిటి?", "ஓம் விதி என்றால் என்ன?"),
    ex("physics", "eye", "How does the eye form an image?", "आँख में प्रतिबिंब कैसे बनता है?", "కంటిలో ప్రతిబింబం ఎలా ఏర్పడుతుంది?", "கண்ணில் பிம்பம் எப்படி உருவாகிறது?"),
    ex("physics", "sun", "How does a solar eclipse happen?", "सूर्य ग्रहण कैसे होता है?", "సూర్యగ్రహణం ఎలా ఏర్పడుతుంది?", "சூரிய கிரகணம் எப்படி ஏற்படுகிறது?"),
    ex("chemistry", "beaker", "What happens when an acid meets a base?", "अम्ल और क्षार मिलने पर क्या होता है?", "ఆమ్లం, క్షారం కలిస్తే ఏమవుతుంది?", "அமிலமும் காரமும் சேர்ந்தால் என்ன ஆகும்?"),
    ex("chemistry", "atom", "How do atoms form bonds?", "परमाणु आपस में बंध कैसे बनाते हैं?", "పరమాణువులు బంధాలను ఎలా ఏర్పరుస్తాయి?", "அணுக்கள் எப்படி பிணைப்பை உருவாக்குகின்றன?"),
    ex("chemistry", "drop", "Why does iron rust?", "लोहे में जंग क्यों लगता है?", "ఇనుము ఎందుకు తుప్పు పడుతుంది?", "இரும்பு ஏன் துருப்பிடிக்கிறது?"),
    ex("biology", "heart", "Why does blood pass through the heart twice?", "रक्त हृदय से दो बार क्यों गुज़रता है?", "రక్తం గుండె గుండా రెండుసార్లు ఎందుకు వెళ్తుంది?", "இரத்தம் இதயத்தின் வழியே ஏன் இருமுறை செல்கிறது?"),
    ex("biology", "cell", "How does a cell divide?", "कोशिका का विभाजन कैसे होता है?", "కణం ఎలా విభజన చెందుతుంది?", "செல் எப்படி பிரிகிறது?"),
    ex("biology", "seed", "Why do children look like their parents?", "बच्चे माता-पिता जैसे क्यों दिखते हैं?", "పిల్లలు తల్లిదండ్రులను ఎందుకు పోలి ఉంటారు?", "குழந்தைகள் பெற்றோரைப் போல் ஏன் இருக்கிறார்கள்?"),
    ex("social", "cloud", "What causes the monsoon?", "मानसून क्यों आता है?", "రుతుపవనాలు ఎందుకు వస్తాయి?", "பருவமழை ஏன் வருகிறது?"),
    ex("social", "fire", "What led to the French Revolution?", "फ्रांसीसी क्रांति क्यों हुई?", "ఫ్రెంచ్ విప్లవం ఎందుకు వచ్చింది?", "பிரெஞ்சுப் புரட்சி ஏன் ஏற்பட்டது?"),
    ex("social", "house", "How does Parliament make a law?", "संसद कानून कैसे बनाती है?", "పార్లమెంటు చట్టాన్ని ఎలా చేస్తుంది?", "நாடாளுமன்றம் சட்டத்தை எப்படி இயற்றுகிறது?"),
    ex("economics", "curve", "Why does the demand curve slope down?", "माँग वक्र नीचे क्यों ढलता है?", "డిమాండ్ రేఖ కిందికి ఎందుకు వాలుతుంది?", "தேவை வளைவு ஏன் கீழே சரிகிறது?"),
    ex("economics", "coin", "What is inflation?", "महँगाई क्या होती है?", "ద్రవ్యోల్బణం అంటే ఏమిటి?", "பணவீக்கம் என்றால் என்ன?"),
    ex("economics", "house", "How do banks earn money?", "बैंक पैसे कैसे कमाते हैं?", "బ్యాంకులు డబ్బు ఎలా సంపాదిస్తాయి?", "வங்கிகள் எப்படி பணம் ஈட்டுகின்றன?"),
    ex("computer", "loop", "What is a loop in a program?", "प्रोग्राम में लूप क्या होता है?", "ప్రోగ్రామ్‌లో లూప్ అంటే ఏమిటి?", "நிரலில் லூப் என்றால் என்ன?"),
    ex("computer", "switch", "How do computers count with 0 and 1?", "कंप्यूटर 0 और 1 से कैसे गिनता है?", "కంప్యూటర్ 0, 1తో ఎలా లెక్కిస్తుంది?", "கணினி 0, 1 கொண்டு எப்படி எண்ணுகிறது?"),
    ex("computer", "earth", "What happens when I open a website?", "वेबसाइट खोलने पर क्या होता है?", "వెబ్‌సైట్ తెరిచినప్పుడు ఏమి జరుగుతుంది?", "இணையதளத்தைத் திறக்கும்போது என்ன நடக்கிறது?"),
    ex("english", "person", "What is reported speech?", "Reported speech क्या होता है?", "Reported speech అంటే ఏమిటి?", "Reported speech என்றால் என்ன?"),
    ex("english", "clock", "When do I use since and for?", "since और for कब लगाते हैं?", "since, for ఎప్పుడు వాడాలి?", "since, for எப்போது பயன்படுத்த வேண்டும்?"),
    ex("english", "moon", "What is a metaphor?", "Metaphor क्या होता है?", "Metaphor అంటే ఏమిటి?", "Metaphor என்றால் என்ன?"),
  ],
};

/** With no subject picked, the notes take turns: one from each subject, then round again. */
export function examplesFor(classLevel: number, subject: SubjectId | null): Example[] {
  const all = EXAMPLES[bandForClass(classLevel).id];
  const of = (s: SubjectId) => all.filter((e) => fitSubject(e.subject, classLevel) === s);
  if (subject) return of(subject);
  const piles = subjectsForClass(classLevel).map(of);
  const most = Math.max(...piles.map((p) => p.length));
  return Array.from({ length: most }, (_, i) => piles.flatMap((p) => p[i] ?? [])).flat();
}
