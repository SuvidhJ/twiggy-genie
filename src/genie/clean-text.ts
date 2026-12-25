/** Removes model control marks ("<|system|>", "[INST]") and invisible characters. Hindi and emoji stay as they are. */
export const cleanText = (text: string) =>
  text
    .normalize('NFC')
    .replace(
      /<[|｜][^>]{0,60}[|｜]>|<\/?(s|system|user|assistant|tool_call|tool_response|think|im_start|im_end)>|\[\/?(INST|SYS)\]/gi,
      ' ',
    )
    .replace(/[<＜][|｜]|[|｜][>＞]/g, ' ')
    .replace(/[\u0000-\u001f\u007f\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, ' ')
    .replace(/ {2,}/g, ' ')
    .trim();
