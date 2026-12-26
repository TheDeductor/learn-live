import type { NoteArt } from "@/components/StickyNote";
import type { BandId } from "./bands";
import type { LangCode } from "./langs";

type Example = { art: NoteArt; text: Record<LangCode, string> };
const ex = (art: NoteArt, en: string, hi: string, te: string, ta: string): Example => ({
  art,
  text: { "en-IN": en, "hi-IN": hi, "te-IN": te, "ta-IN": ta },
});

export const EXAMPLES_SHOWN = 3;

/** Starter doubts that suit the class, in sets of three. "More ideas" moves to the next set. */
export const EXAMPLES: Record<BandId, Example[]> = {
  primary: [
    ex("plant", "Why do plants need sunlight?", "पौधों को धूप क्यों चाहिए?", "మొక్కలకు సూర్యకాంతి ఎందుకు కావాలి?", "தாவரங்களுக்கு சூரிய ஒளி ஏன் தேவை?"),
    ex("rain", "How does rain form?", "बारिश कैसे होती है?", "వర్షం ఎలా పడుతుంది?", "மழை எப்படி பெய்கிறது?"),
    ex("fraction", "What is 1/2 + 1/4?", "1/2 + 1/4 कितना होता है?", "1/2 + 1/4 ఎంత?", "1/2 + 1/4 எவ்வளவு?"),
    ex("fish", "How do fish breathe?", "मछली साँस कैसे लेती है?", "చేపలు ఎలా ఊపిరి పీల్చుకుంటాయి?", "மீன்கள் எப்படி சுவாசிக்கின்றன?"),
    ex("moon", "Why does the Moon change shape?", "चाँद का आकार क्यों बदलता है?", "చంద్రుని ఆకారం ఎందుకు మారుతుంది?", "நிலவின் வடிவம் ஏன் மாறுகிறது?"),
    ex("magnet", "What does a magnet pull?", "चुंबक किसे खींचता है?", "అయస్కాంతం వేటిని ఆకర్షిస్తుంది?", "காந்தம் எதை ஈர்க்கும்?"),
  ],
  middle: [
    ex("leaf", "How does photosynthesis work?", "प्रकाश संश्लेषण कैसे होता है?", "కిరణజన్య సంయోగక్రియ ఎలా జరుగుతుంది?", "ஒளிச்சேர்க்கை எப்படி நடக்கிறது?"),
    ex("bulb", "How does a bulb light up?", "बल्ब कैसे जलता है?", "బల్బు ఎలా వెలుగుతుంది?", "பல்பு எப்படி எரிகிறது?"),
    ex("earth", "Why do we have day and night?", "दिन और रात क्यों होते हैं?", "పగలు, రాత్రి ఎందుకు వస్తాయి?", "பகல், இரவு ஏன் வருகின்றன?"),
    ex("heart", "How does the heart pump blood?", "हृदय रक्त कैसे पंप करता है?", "గుండె రక్తాన్ని ఎలా పంపు చేస్తుంది?", "இதயம் இரத்தத்தை எப்படி செலுத்துகிறது?"),
    ex("ball", "Why does a rolling ball stop?", "लुढ़कती गेंद क्यों रुक जाती है?", "దొర్లే బంతి ఎందుకు ఆగిపోతుంది?", "உருளும் பந்து ஏன் நின்றுவிடுகிறது?"),
    ex("steam", "How does water turn into vapour?", "पानी भाप कैसे बनता है?", "నీరు ఆవిరిగా ఎలా మారుతుంది?", "நீர் எப்படி ஆவியாகிறது?"),
  ],
  senior: [
    ex("battery", "What is Ohm's law?", "ओम का नियम क्या है?", "ఓమ్ నియమం అంటే ఏమిటి?", "ஓம் விதி என்றால் என்ன?"),
    ex("beaker", "What happens when an acid meets a base?", "अम्ल और क्षार मिलने पर क्या होता है?", "ఆమ్లం, క్షారం కలిస్తే ఏమవుతుంది?", "அமிலமும் காரமும் சேர்ந்தால் என்ன ஆகும்?"),
    ex("curve", "Why does the demand curve slope down?", "माँग वक्र नीचे क्यों ढलता है?", "డిమాండ్ రేఖ కిందికి ఎందుకు వాలుతుంది?", "தேவை வளைவு ஏன் கீழே சரிகிறது?"),
    ex("atom", "How do atoms form bonds?", "परमाणु आपस में बंध कैसे बनाते हैं?", "పరమాణువులు బంధాలను ఎలా ఏర్పరుస్తాయి?", "அணுக்கள் எப்படி பிணைப்பை உருவாக்குகின்றன?"),
    ex("eye", "How does the eye form an image?", "आँख में प्रतिबिंब कैसे बनता है?", "కంటిలో ప్రతిబింబం ఎలా ఏర్పడుతుంది?", "கண்ணில் பிம்பம் எப்படி உருவாகிறது?"),
    ex("sun", "How does a solar eclipse happen?", "सूर्य ग्रहण कैसे होता है?", "సూర్యగ్రహణం ఎలా ఏర్పడుతుంది?", "சூரிய கிரகணம் எப்படி ஏற்படுகிறது?"),
  ],
};
