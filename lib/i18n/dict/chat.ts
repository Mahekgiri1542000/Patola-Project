// Chat assistant replies (lib/chat.ts) and chat API errors.
import type { Tr } from "../types";

export const en = {
  "bot.status.PENDING": "received and waiting for confirmation",
  "bot.status.CONFIRMED": "confirmed and being packed",
  "bot.status.SHIPPED": "shipped and on its way",
  "bot.status.DELIVERED": "delivered",
  "bot.status.CANCELLED": "cancelled",

  "bot.faq.ship":
    "Every order is dispatched within 24 hours and delivered in 3–6 working days across India, with free shipping. You'll get a tracking link by email as soon as it ships. For delivery outside India, ask for a person and our team will quote you.",
  "bot.faq.returns":
    "You can return or exchange any unworn piece within 7 days of delivery, with its tags and certificate. Write to us here with your order number and we'll arrange a free pickup. Refunds reach your original payment method within 5–7 working days.",
  "bot.faq.care":
    "Patola silk is happiest with dry cleaning only. Store it folded in a muslin cloth, away from direct sun, and refold it along different lines every few months so the creases don't set. Never spray perfume directly on the silk.",
  "bot.faq.authentic":
    "Every Patola we sell is handwoven, Silk Mark certified, and bought directly from the weaving family. Each piece ships with a certificate of authenticity and the name of the family who made it.",
  "bot.faq.payment": "We accept UPI and Cash on Delivery today. Prices include taxes, and orders are charged in Indian Rupees.",
  "bot.faq.custom":
    "Custom colours and designs are possible for Double Ikat sarees, with 4–6 months of weaving time. Ask for a person and our team will take you through the options.",

  "bot.notOnAccount": "I couldn't find order {number} on your account. Please check the number, or send it along with the email you used at checkout.",
  "bot.needEmail": "To keep your details private, please send the order number together with the email you used at checkout, for example: {number} you@example.com",
  "bot.item1": "1 item",
  "bot.itemsN": "{n} items",
  "bot.orderLine": "Order {number} ({items}, {total}) is {status}.",
  "bot.shippedEta": "It usually arrives within 3–6 working days.",
  "bot.seeAccount": "You can see full details under My account → Orders.",
  "bot.latest": "Here are your latest orders:",
  "bot.noOrders": "I don't see any orders on your account yet. If you ordered as a guest, send the order number and the email you used.",
  "bot.askNumber": "Happy to help. Please send your order number (it looks like GP261203-AB12CD) and the email you used at checkout.",

  "bot.handoff": "I've let our team know. Someone will reply right here, usually within a few minutes between 10am and 7pm IST. You can keep browsing; this chat stays open.",
  "bot.budgetSarees": "Here are a few sarees up to {amount}:",
  "bot.budgetPieces": "Here are a few pieces up to {amount}:",
  "bot.nearest": "Nothing in stock at that price right now. These are the closest:",
  "bot.greeting": "Namaste! How can I help? You can ask about an order, shipping, returns, silk care, or tell me what you're looking for.",
  "bot.found": "These might be what you're looking for:",
  "bot.gotFile": "Thanks, got it. I've passed this to our team, and someone will look at it and reply right here (10am–7pm IST).",
  "bot.fallback": "I'm not sure about that one, so I've passed your question to our team. They'll reply here shortly (10am–7pm IST).",
  "chat.menu": "More options",
  "chat.exportChat": "Download chat (.txt)",
  "chat.exportFiles": "Download all files (.zip)",
  "chat.noFiles": "No files in this chat yet",
  "chat.transcript": "Chat transcript",
  "chat.edited": "edited",

  "bot.err.rate": "You're sending messages too quickly. Please wait a moment.",
  "bot.err.invalid": "Invalid message",
};

export const hi: Tr<typeof en> = {
  "bot.status.PENDING": "मिल गया है और पुष्टि की प्रतीक्षा में है",
  "bot.status.CONFIRMED": "पुष्ट हो गया है और पैक किया जा रहा है",
  "bot.status.SHIPPED": "भेज दिया गया है और रास्ते में है",
  "bot.status.DELIVERED": "पहुँच गया है",
  "bot.status.CANCELLED": "रद्द कर दिया गया है",

  "bot.faq.ship":
    "हर ऑर्डर 24 घंटों के भीतर भेज दिया जाता है और पूरे भारत में 3–6 कार्यदिवसों में मुफ़्त शिपिंग के साथ पहुँचता है। ऑर्डर भेजते ही आपको ईमेल पर ट्रैकिंग लिंक मिल जाएगा। भारत के बाहर डिलीवरी के लिए किसी व्यक्ति से बात करने को कहें, हमारी टीम आपको खर्च बताएगी।",
  "bot.faq.returns":
    "डिलीवरी के 7 दिनों के भीतर आप कोई भी बिना पहनी कृति उसके टैग और प्रमाणपत्र के साथ लौटा या बदल सकते हैं। अपना ऑर्डर नंबर यहीं लिखें, हम मुफ़्त पिकअप की व्यवस्था करेंगे। रिफ़ंड 5–7 कार्यदिवसों में आपके मूल भुगतान माध्यम पर पहुँच जाता है।",
  "bot.faq.care":
    "पटोला रेशम के लिए केवल ड्राई क्लीनिंग सबसे अच्छी है। इसे मलमल के कपड़े में तह करके, सीधी धूप से दूर रखें, और हर कुछ महीनों में अलग तह लगाएँ ताकि सिलवटें पक्की न हों। रेशम पर कभी सीधे परफ़्यूम न छिड़कें।",
  "bot.faq.authentic":
    "हमारा हर पटोला हाथ से बुना, Silk Mark प्रमाणित और सीधे बुनकर परिवार से खरीदा गया है। हर कृति के साथ प्रामाणिकता का प्रमाणपत्र और उसे बनाने वाले परिवार का नाम भेजा जाता है।",
  "bot.faq.payment": "फ़िलहाल हम UPI और डिलीवरी पर नकद भुगतान स्वीकार करते हैं। कीमतों में टैक्स शामिल है और ऑर्डर का भुगतान भारतीय रुपये में होता है।",
  "bot.faq.custom":
    "डबल इकत साड़ियों में अपनी पसंद के रंग और डिज़ाइन बनवाए जा सकते हैं, जिनकी बुनाई में 4–6 महीने लगते हैं। किसी व्यक्ति से बात करने को कहें, हमारी टीम आपको सारे विकल्प बताएगी।",

  "bot.notOnAccount": "आपके खाते में ऑर्डर {number} नहीं मिला। कृपया नंबर जाँचें, या उसे चेकआउट में इस्तेमाल किए गए ईमेल के साथ भेजें।",
  "bot.needEmail": "आपकी जानकारी सुरक्षित रखने के लिए कृपया ऑर्डर नंबर के साथ चेकआउट में इस्तेमाल किया गया ईमेल भी भेजें, जैसे: {number} you@example.com",
  "bot.item1": "1 आइटम",
  "bot.itemsN": "{n} आइटम",
  "bot.orderLine": "ऑर्डर {number} ({items}, {total}) {status}।",
  "bot.shippedEta": "यह आम तौर पर 3–6 कार्यदिवसों में पहुँच जाता है।",
  "bot.seeAccount": "पूरी जानकारी मेरा खाता → ऑर्डर में देखें।",
  "bot.latest": "ये रहे आपके हाल के ऑर्डर:",
  "bot.noOrders": "आपके खाते में अभी कोई ऑर्डर नहीं दिख रहा। अगर आपने गेस्ट के रूप में ऑर्डर किया था, तो ऑर्डर नंबर और इस्तेमाल किया गया ईमेल भेजें।",
  "bot.askNumber": "ज़रूर मदद करूँगा। कृपया अपना ऑर्डर नंबर (जैसे GP261203-AB12CD) और चेकआउट में इस्तेमाल किया गया ईमेल भेजें।",

  "bot.handoff": "मैंने हमारी टीम को बता दिया है। सुबह 10 से शाम 7 बजे (IST) के बीच आम तौर पर कुछ ही मिनटों में कोई यहीं जवाब देगा। आप ब्राउज़ करते रहें, यह चैट खुली रहेगी।",
  "bot.budgetSarees": "{amount} तक की कुछ साड़ियाँ ये रहीं:",
  "bot.budgetPieces": "{amount} तक की कुछ कृतियाँ ये रहीं:",
  "bot.nearest": "इस कीमत में अभी कुछ स्टॉक में नहीं है। ये सबसे नज़दीकी विकल्प हैं:",
  "bot.greeting": "नमस्ते! मैं कैसे मदद करूँ? आप ऑर्डर, शिपिंग, वापसी, रेशम की देखभाल के बारे में पूछ सकते हैं, या बताइए कि आप क्या ढूँढ रहे हैं।",
  "bot.found": "शायद आप यही ढूँढ रहे हैं:",
  "bot.gotFile": "धन्यवाद, मिल गया। मैंने इसे हमारी टीम को भेज दिया है, कोई इसे देखकर यहीं जवाब देगा (सुबह 10 से शाम 7 बजे IST)।",
  "bot.fallback": "इसके बारे में मुझे पक्का नहीं पता, इसलिए मैंने आपका सवाल हमारी टीम को भेज दिया है। वे जल्द ही यहाँ जवाब देंगे (सुबह 10 से शाम 7 बजे IST)।",
  "chat.menu": "और विकल्प",
  "chat.exportChat": "चैट डाउनलोड करें (.txt)",
  "chat.exportFiles": "सभी फ़ाइलें डाउनलोड करें (.zip)",
  "chat.noFiles": "इस चैट में अभी कोई फ़ाइल नहीं है",
  "chat.transcript": "चैट का रिकॉर्ड",
  "chat.edited": "संपादित",

  "bot.err.rate": "आप बहुत जल्दी-जल्दी संदेश भेज रहे हैं। कृपया थोड़ा रुकें।",
  "bot.err.invalid": "अमान्य संदेश",
};

export const gu: Tr<typeof en> = {
  "bot.status.PENDING": "મળી ગયો છે અને પુષ્ટિની રાહ જોઈ રહ્યો છે",
  "bot.status.CONFIRMED": "પુષ્ટિ થઈ ગઈ છે અને પૅક થઈ રહ્યો છે",
  "bot.status.SHIPPED": "મોકલાઈ ગયો છે અને રસ્તામાં છે",
  "bot.status.DELIVERED": "પહોંચી ગયો છે",
  "bot.status.CANCELLED": "રદ કરવામાં આવ્યો છે",

  "bot.faq.ship":
    "દરેક ઓર્ડર 24 કલાકમાં રવાના થાય છે અને આખા ભારતમાં 3–6 કામકાજના દિવસોમાં મફત શિપિંગ સાથે પહોંચે છે. ઓર્ડર મોકલાતાં જ તમને ઈમેલ પર ટ્રેકિંગ લિંક મળશે. ભારત બહાર ડિલિવરી માટે કોઈ વ્યક્તિ સાથે વાત કરવાનું કહો, અમારી ટીમ તમને ખર્ચ જણાવશે.",
  "bot.faq.returns":
    "ડિલિવરીના 7 દિવસમાં તમે કોઈ પણ ન પહેરેલી કૃતિ તેના ટૅગ અને પ્રમાણપત્ર સાથે પાછી આપી કે બદલી શકો છો. તમારો ઓર્ડર નંબર અહીં લખો, અમે મફત પિકઅપ ગોઠવીશું. રિફંડ 5–7 કામકાજના દિવસોમાં તમારી મૂળ ચુકવણી પદ્ધતિમાં પહોંચે છે.",
  "bot.faq.care":
    "પટોળાના રેશમ માટે ફક્ત ડ્રાય ક્લીનિંગ જ શ્રેષ્ઠ છે. તેને મલમલના કપડામાં ગડી વાળીને, સીધા તડકાથી દૂર રાખો, અને દર થોડા મહિને જુદી રીતે ગડી વાળો જેથી કરચલી પાકી ન થાય. રેશમ પર ક્યારેય સીધું પરફ્યુમ ન છાંટો.",
  "bot.faq.authentic":
    "અમે વેચીએ છીએ તે દરેક પટોળું હાથવણાટનું, Silk Mark પ્રમાણિત અને સીધું વણકર પરિવાર પાસેથી ખરીદેલું છે. દરેક કૃતિ સાથે પ્રમાણિકતાનું પ્રમાણપત્ર અને તેને બનાવનાર પરિવારનું નામ મોકલાય છે.",
  "bot.faq.payment": "હાલમાં અમે UPI અને ડિલિવરી વખતે રોકડ ચુકવણી સ્વીકારીએ છીએ. કિંમતોમાં કર સામેલ છે અને ઓર્ડરની ચુકવણી ભારતીય રૂપિયામાં થાય છે.",
  "bot.faq.custom":
    "ડબલ ઇકત સાડીઓમાં તમારી પસંદના રંગ અને ડિઝાઇન બનાવી શકાય છે, જેના વણાટમાં 4–6 મહિના લાગે છે. કોઈ વ્યક્તિ સાથે વાત કરવાનું કહો, અમારી ટીમ તમને બધા વિકલ્પો સમજાવશે.",

  "bot.notOnAccount": "તમારા ખાતામાં ઓર્ડર {number} મળ્યો નહીં. કૃપા કરીને નંબર તપાસો, અથવા ચેકઆઉટમાં વાપરેલા ઈમેલ સાથે મોકલો.",
  "bot.needEmail": "તમારી વિગતો સુરક્ષિત રાખવા કૃપા કરીને ઓર્ડર નંબર સાથે ચેકઆઉટમાં વાપરેલો ઈમેલ પણ મોકલો, દા.ત.: {number} you@example.com",
  "bot.item1": "1 વસ્તુ",
  "bot.itemsN": "{n} વસ્તુઓ",
  "bot.orderLine": "ઓર્ડર {number} ({items}, {total}) {status}.",
  "bot.shippedEta": "તે સામાન્ય રીતે 3–6 કામકાજના દિવસોમાં પહોંચી જાય છે.",
  "bot.seeAccount": "સંપૂર્ણ વિગતો મારું ખાતું → ઓર્ડરમાં જુઓ.",
  "bot.latest": "આ રહ્યા તમારા તાજેતરના ઓર્ડર:",
  "bot.noOrders": "તમારા ખાતામાં હજી કોઈ ઓર્ડર દેખાતો નથી. જો તમે ગેસ્ટ તરીકે ઓર્ડર કર્યો હોય, તો ઓર્ડર નંબર અને વાપરેલો ઈમેલ મોકલો.",
  "bot.askNumber": "ચોક્કસ મદદ કરીશ. કૃપા કરીને તમારો ઓર્ડર નંબર (જેમ કે GP261203-AB12CD) અને ચેકઆઉટમાં વાપરેલો ઈમેલ મોકલો.",

  "bot.handoff": "મેં અમારી ટીમને જણાવી દીધું છે. સવારે 10 થી સાંજે 7 (IST) વચ્ચે સામાન્ય રીતે થોડી મિનિટોમાં કોઈ અહીં જ જવાબ આપશે. તમે બ્રાઉઝ કરતા રહો, આ ચેટ ખુલ્લી રહેશે.",
  "bot.budgetSarees": "{amount} સુધીની કેટલીક સાડીઓ આ રહી:",
  "bot.budgetPieces": "{amount} સુધીની કેટલીક કૃતિઓ આ રહી:",
  "bot.nearest": "આ કિંમતમાં હાલ કંઈ સ્ટોકમાં નથી. આ સૌથી નજીકના વિકલ્પો છે:",
  "bot.greeting": "નમસ્તે! હું કેવી રીતે મદદ કરું? તમે ઓર્ડર, શિપિંગ, રિટર્ન, રેશમની કાળજી વિશે પૂછી શકો છો, અથવા જણાવો કે તમે શું શોધી રહ્યા છો.",
  "bot.found": "કદાચ તમે આ જ શોધી રહ્યા છો:",
  "bot.gotFile": "આભાર, મળી ગયું. મેં આ અમારી ટીમને મોકલ્યું છે, કોઈ તેને જોઈને અહીં જ જવાબ આપશે (સવારે 10 થી સાંજે 7 IST).",
  "bot.fallback": "આ વિશે મને ચોક્કસ ખબર નથી, એટલે મેં તમારો પ્રશ્ન અમારી ટીમને મોકલ્યો છે. તેઓ ટૂંક સમયમાં અહીં જવાબ આપશે (સવારે 10 થી સાંજે 7 IST).",
  "chat.menu": "વધુ વિકલ્પો",
  "chat.exportChat": "ચેટ ડાઉનલોડ કરો (.txt)",
  "chat.exportFiles": "બધી ફાઇલો ડાઉનલોડ કરો (.zip)",
  "chat.noFiles": "આ ચેટમાં હજી કોઈ ફાઇલ નથી",
  "chat.transcript": "ચેટનો રેકોર્ડ",
  "chat.edited": "સુધારેલ",

  "bot.err.rate": "તમે બહુ ઝડપથી સંદેશા મોકલી રહ્યા છો. કૃપા કરીને થોડી વાર રાહ જુઓ.",
  "bot.err.invalid": "અમાન્ય સંદેશ",
};
