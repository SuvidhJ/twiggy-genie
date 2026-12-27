// Is this message a plain yes, a plain no, or something for the model? Used only while a preview is waiting.
// Every word must be on a list. A yes we miss costs one more tap; a yes we imagine costs an order.

const words = (text: string) => new Set(text.trim().split(/\s+/));

/** One of these must be present... */
const YES_STRONG = words(`
  bilkul confirm confirmed haa haan haanji han hanji k kardo manga mangwa mangwado ok okay proceed sure y yeah
  yep yes yess yesss yup कर जी मंगवा हाँ हां`);
/** ...and every other word must be one of these. */
const YES_SOFT = words(`
  abhi ahead bhai bro chalega correct de dedo dijiye done do fine for genie go good great ha hai it ji kar karo
  lets looks my now order perfect place please pls plz sahi se sir sounds thats the theek thing then thik yaar
  ऑर्डर ठीक दीजिए दो है`);
/** Or the whole message is one of these. */
const YES_PHRASE = new Set([
  'chalega',
  'do it',
  'go ahead',
  'go ahead and place it',
  'go for it',
  'ha',
  'ha ji',
  'i confirm',
  'ji',
  'ji ha',
  'kar do',
  'lets do it',
  'looks good',
  'order it',
  'order kar do',
  'order now',
  'perfect',
  'place it',
  'place order',
  'place the order',
  'sahi hai',
  'sounds good',
  'theek hai',
  'theek hai ji',
  'theek hai kar do',
  'theek hai order kar do',
  'thik hai',
  'thik hai kar do',
  'yes go for it',
  'chalo kar do',
  'done place it',
  'perfect order it',
  'perfect place it',
  'looks good order it',
  'theek hai order karo',
  'sahi hai kar do',
  'yes i confirm',
  'yes thats right',
  'ठीक है',
]);

// The same three lists for no.
const NO_STRONG = words(`
  cancel chhodo chodo dont mat n na nah nahi nahin nai nevermind no nope rehne ruk ruko stop wait नहीं मत रहने
  रुको`);
const NO_SOFT = words(`
  abhi bhai bro chahiye do genie hai hold it jao kar karna karo leave my not now on order place please pls plz
  thank thanks that the theek thik this yaar yet you zara अभी करो चाहिए दो`);
const NO_PHRASE = new Set([
  'do not',
  'do not order',
  'do not place it',
  'forget it',
  'hold on',
  'leave it',
  'never mind',
  'no hold on',
  'later',
  'maybe later',
  'not now',
  'not now thanks',
  'not yet',
  'नहीं चाहिए',
]);

/** Politeness that changes nothing. */
const FILLERS = words('abhi bhai bro genie now please pls plz thank thanks yaar you');
/** Hindi "do" (दो) means "two" as well as "give". After these words it means "give" or "do". */
const BEFORE_DO = words('kar mangwa manga de lets rehne कर मंगवा दे रहने');

export function yesOrNo(message: string): 'yes' | 'no' | 'other' {
  if (/^\s*(?:👍\p{Emoji_Modifier}?\s*)+$/u.test(message)) return 'yes';
  if (/[?❌👎🚫✋🛑]/u.test(message)) return 'other';
  const said =
    message
      .toLowerCase()
      .normalize('NFC')
      .replace(/['’]/g, '')
      .match(/[\p{L}\p{M}\p{N}_]+/gu) ?? [];
  if (!said.length || said.length > 7) return 'other';
  const maybeTwo = said.some(
    (word, i) =>
      ['do', 'दो'].includes(word) && !['it', 'not'].includes(said[i + 1] ?? '') && !BEFORE_DO.has(said[i - 1] ?? ''),
  );
  if (maybeTwo) return 'other';

  const whole = said.join(' ');
  const core = said.filter(word => !FILLERS.has(word)).join(' ');
  if (NO_PHRASE.has(whole) || NO_PHRASE.has(core)) return 'no';
  if (YES_PHRASE.has(whole) || YES_PHRASE.has(core)) return 'yes';
  if (said.some(word => NO_STRONG.has(word)))
    return said.every(word => NO_STRONG.has(word) || NO_SOFT.has(word)) ? 'no' : 'other';
  if (said.some(word => YES_STRONG.has(word)) && said.every(word => YES_STRONG.has(word) || YES_SOFT.has(word)))
    return 'yes';
  return 'other';
}

// ---------- The answer to "Are you allergic to it?". Here "cancel" is not a no and "ok" is not a yes.

const ALLERGIC = `
  y|yes|yess|yeah|yep|yup|ha|haa|haan|han|ji|ji haan|haan ji|haanji|bilkul|of course
  |हाँ|हां|हा|जी|जी हाँ|जी हां|हाँ जी|हां जी|बिल्कुल`;
const ALLERGIC_MORE =
  'i am|very|very much|a little|badly|severely|severe|unfortunately|bahut|please avoid it|allergic|hai|allergy hai|है|एलर्जी है|allergic hoon|i am allergic|im allergic';
const ALLERGIC_ALONE = 'i am|(i am |im |very |severely )?allergic|allergy hai|एलर्जी है|मुझे एलर्जी है';
const FINE = 'n|no|nope|nah|na|nahi|nahin|nahi ji|ji nahi|नहीं|नही|जी नहीं|नहीं जी';
const FINE_MORE =
  'im not|i am not|its fine|im fine|(i am |im )?not allergic( to (it|that|this|them))?|no allergy|allergy nahi hai|hai|है|एलर्जी नहीं है';
const FINE_ALONE = `
  its (fine|ok|okay|all right)|fine|not allergic|(i am|im) not( allergic( to (it|that|this|them))?)?|no allergy
  |koi allergy nahi( hai)?|allergy nahi hai|(कोई )?एलर्जी नहीं है|कोई बात नहीं`;
const exactly = (start: string, more: string, alone: string) =>
  new RegExp(`^(?:(?:${start})(?: (?:${more}))?|${alone})$`.replace(/\n\s*/g, ''));
const IS_ALLERGIC = exactly(ALLERGIC, ALLERGIC_MORE, ALLERGIC_ALONE);
const IS_FINE = exactly(FINE, FINE_MORE, FINE_ALONE);

export function allergyAnswer(message: string): 'yes' | 'no' | 'other' {
  const said = message
    .normalize('NFC')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[.!,।\s]+/g, ' ')
    .trim();
  return IS_ALLERGIC.test(said) ? 'yes' : IS_FINE.test(said) ? 'no' : 'other';
}
