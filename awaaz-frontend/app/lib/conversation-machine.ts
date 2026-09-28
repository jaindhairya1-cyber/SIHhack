/**
 * Awaaz-AI Conversational Complaint State Machine
 *
 * Implements deterministic conversation state transitions for citizen grievance intake.
 * Features:
 * 1. Multi-language detection (ENGLISH, HINDI, HINGLISH) and localized assistant responses.
 * 2. Conversational commands: Cancel, Reset, Back, Change Problem, Change Address.
 * 3. Strict payload isolation: Conversational answers and commands NEVER corrupt description or department.
 * 4. Dynamic location handling: Address stored strictly in draft.address without hardcoded defaults.
 */

export type AppLanguage = 'ENGLISH' | 'HINDI' | 'HINGLISH'

export type ConversationState =
  | 'INITIAL_PROBLEM'
  | 'CLARIFICATION'
  | 'DEPARTMENT_CONFIRMATION'
  | 'ATTACHMENT_DECISION'
  | 'ATTACHMENT_UPLOAD'
  | 'ADDRESS'
  | 'URGENCY'
  | 'FINAL_CONFIRMATION'
  | 'SUBMITTING'

export interface ComplaintDraft {
  title: string
  description: string // ONLY the actual problem statement
  department: string // e.g. "Electricity Board"
  department_id: number // e.g. 2
  category: string
  urgency: number
  address: string | null // Explicitly null if not provided
  ward_zone: string | null
  hasAttachment: boolean | null
}

export interface ConversationContext {
  state: ConversationState
  draft: ComplaintDraft
  language: AppLanguage
  pendingQuestion?: string
  lastUserResponse?: string
}

export interface ProcessInputResult {
  nextContext: ConversationContext
  assistantMessage: string
  shouldOpenAttachmentPicker?: boolean
  shouldSubmit?: boolean
  shouldClearFiles?: boolean
}

// ── Department Detection Helper ───────────────────────────────────────────────

export function detectDeptWithId(text: string): { name: string; id: number; category: string } {
  const t = (text || '').toLowerCase()
  if (t.includes('paani') || t.includes('water') || t.includes('naali') || t.includes('drain') || t.includes('pipe') || t.includes('leakage') || t.includes('sewer') || t.includes('sewage') || t.includes('नल') || t.includes('पानी') || t.includes('सीवर')) {
    return { name: 'Water Supply & Sewerage', id: 3, category: 'WATER_SUPPLY' }
  }
  if (t.includes('light') || t.includes('bijli') || t.includes('electricity') || t.includes('street') || t.includes('pole') || t.includes('power') || t.includes('bulb') || t.includes('बिजली') || t.includes('बत्ती') || t.includes('लाइट')) {
    return { name: 'Electricity Board', id: 2, category: 'STREET_LIGHTING' }
  }
  if (t.includes('garbage') || t.includes('kachra') || t.includes('safai') || t.includes('sanitation') || t.includes('dump') || t.includes('trash') || t.includes('waste') || t.includes('sweeping') || t.includes('कचरा') || t.includes('सफाई') || t.includes('कूड़ा')) {
    return { name: 'Sanitation Dept.', id: 1, category: 'SOLID_WASTE' }
  }
  if (t.includes('road') || t.includes('pothole') || t.includes('sadak') || t.includes('gaddha') || t.includes('bridge') || t.includes('footpath') || t.includes('crater') || t.includes('सड़क') || t.includes('गड्ढा') || t.includes('पुल')) {
    return { name: 'Public Works (PWD)', id: 11, category: 'ROADS' }
  }
  return { name: 'Municipal Corporation', id: 1, category: 'GENERAL' }
}

// ── Language Detection Helper ─────────────────────────────────────────────────

const ENGLISH_KEYWORDS = new Set([
  'the', 'is', 'are', 'am', 'was', 'were', 'there', 'their', 'my', 'your', 'our',
  'this', 'that', 'these', 'those', 'have', 'has', 'had', 'not', 'with', 'from',
  'for', 'about', 'please', 'working', 'broken', 'leakage', 'pothole', 'potholes',
  'drain', 'garbage', 'colony', 'street', 'road', 'area', 'complaint', 'issue',
  'light', 'water', 'electricity', 'pole', 'wire', 'wires', 'pipe', 'overflowing',
  'supply', 'near', 'house', 'sector', 'lane', 'help', 'need', 'problem', 'very',
  'big', 'deep', 'dark', 'danger', 'dangerous', 'fix', 'repair', 'replace', 'due',
  'and', 'but', 'in', 'on', 'at', 'to', 'of', 'a', 'an'
])

const HINGLISH_KEYWORDS = new Set([
  'hai', 'hain', 'hoon', 'hun', 'ho', 'mein', 'me', 'par', 'pe', 'se', 'nahi', 'nhi', 'nahin',
  'mera', 'meri', 'mere', 'tera', 'teri', 'tere', 'uska', 'uski', 'uske', 'iska', 'iski', 'iske',
  'bhi', 'ka', 'ki', 'ke', 'ko', 'karo', 'karein', 'karna', 'karne', 'kar', 'raha', 'rahi', 'rahe',
  'gaddha', 'gaddhe', 'sadak', 'paani', 'bijli', 'kachra', 'samasya', 'aur', 'yeh', 'ye', 'woh', 'wo',
  'tha', 'thi', 'apna', 'apne', 'apni', 'bohot', 'bahut', 'bada', 'badi', 'bade', 'kuch',
  'kya', 'kyu', 'kyun', 'jaldi', 'theek', 'kharab', 'band', 'aata', 'aati', 'aate', 'gaya', 'gayi',
  'gaye', 'dikkat', 'pareshani', 'bheja', 'jaayega', 'chahiye', 'chahein', 'mat', 'latak', 'bhai',
  'yaar', 'log', 'yahan', 'wahan', 'kahan', 'kaise', 'kab', 'pura', 'puri', 'pure'
])

const SHORT_CONTEXTUAL_REPLIES = new Set([
  'haan', 'ha', 'haa', 'yes', 'yep', 'yup', 'sure', 'ok', 'okay',
  'nhi', 'nahi', 'no', 'nope', 'nah', 'na', 'none', 'skip', 'done',
  'back', 'piche', 'wapas', 'cancel', 'reset', 'submit'
])

export function detectLanguage(text: string, currentLanguage: AppLanguage = 'HINGLISH'): AppLanguage {
  const trimmed = (text || '').trim()
  if (!trimmed) return currentLanguage

  const lower = trimmed.toLowerCase()
  if (SHORT_CONTEXTUAL_REPLIES.has(lower)) {
    return currentLanguage
  }

  const devanagariMatches = trimmed.match(/[\u0900-\u097F]/g)
  if (devanagariMatches && devanagariMatches.length >= 2) {
    return 'HINDI'
  }

  const words = lower.replace(/[.,!?;:()"-]/g, ' ').split(/\s+/).filter(Boolean)
  if (words.length === 0) return currentLanguage

  let hinglishScore = 0
  let englishScore = 0

  for (const w of words) {
    if (HINGLISH_KEYWORDS.has(w)) {
      hinglishScore++
    }
    if (ENGLISH_KEYWORDS.has(w)) {
      englishScore++
    }
  }

  if (hinglishScore > englishScore) {
    return 'HINGLISH'
  }
  if (englishScore > hinglishScore) {
    return 'ENGLISH'
  }
  if (hinglishScore > 0 && englishScore === 0) {
    return 'HINGLISH'
  }
  if (englishScore > 0 && hinglishScore === 0) {
    return 'ENGLISH'
  }

  if (hinglishScore > 0) {
    return 'HINGLISH'
  }

  return currentLanguage || 'HINGLISH'
}

// ── Command Recognition Helpers ───────────────────────────────────────────────

export function normalizeInput(text: string): string {
  return (text || '').trim().toLowerCase().replace(/[.,!?;:]/g, '')
}

export function isCancelCommand(text: string): boolean {
  const norm = normalizeInput(text)
  const cancelPhrases = [
    'cancel', 'cancel complaint', 'cancel this', 'cancel kar do', 'complaint cancel',
    'cancel karo', 'radd karo', 'radd kar do', 'band karo', 'abort'
  ]
  return cancelPhrases.includes(norm)
}

export function isResetCommand(text: string): boolean {
  const norm = normalizeInput(text)
  const resetPhrases = [
    'reset', 'restart', 'start again', 'nayi complaint', 'phir se shuru karo',
    'new complaint', 'naya complaint', 'restart complaint'
  ]
  return resetPhrases.includes(norm)
}

export function isBackCommand(text: string): boolean {
  const norm = normalizeInput(text)
  const backPhrases = [
    'back', 'go back', 'piche', 'peeche', 'wapas', 'vaapas', 'previous', 'pichla'
  ]
  return backPhrases.includes(norm)
}

export function isChangeProblemCommand(text: string): boolean {
  const norm = normalizeInput(text)
  const phrases = [
    'change problem', 'problem change', 'change complaint', 'samasya badlo',
    'problem badlo', 'samasya change', 'edit problem', 'modify problem'
  ]
  return phrases.includes(norm)
}

export function isChangeAddressCommand(text: string): boolean {
  const norm = normalizeInput(text)
  const phrases = [
    'change address', 'address change', 'location change', 'change location',
    'pata badlo', 'location badlo', 'edit address', 'modify address'
  ]
  return phrases.includes(norm)
}

export function isNegativeResponse(text: string): boolean {
  const norm = normalizeInput(text)
  const exactNegatives = [
    'nhi', 'nahi', 'no', 'nope', 'nah', 'na', 'nopes', 'none',
    'nahi chahiye', 'no attachment', 'skip', 'skip karo', 'nahi hai',
    'attachment nahi hai', 'koi attachment nahi', 'mat lagao', 'aage badho',
    'without photo', 'bina photo', 'without attachment', 'bina attachment',
    'zarurat nahi', 'leave it', 'not needed', 'dont need', "don't need",
    'chhod do', 'rahne do', 'rehne do'
  ]

  if (exactNegatives.includes(norm)) return true

  const words = norm.split(/\s+/)
  if (words.length <= 4 && (words.includes('nhi') || words.includes('nahi') || words.includes('no') || words.includes('skip'))) {
    if (!words.includes('haan') && !words.includes('yes') && !words.includes('attach')) {
      return true
    }
  }

  return false
}

export function isPositiveResponse(text: string): boolean {
  const norm = normalizeInput(text)
  const exactPositives = [
    'haan', 'yes', 'ha', 'haa', 'photo hai', 'attach karna hai', 'attachment hai',
    'video hai', 'upload karna hai', 'upload', 'sure', 'yep', 'yup', 'ha add karna hai',
    'photo lena hai', 'photo bhejta hoon', 'pic hai', 'image hai', 'add photo',
    'add image', 'photo daalna hai', 'attach photo', 'bilkul'
  ]

  if (exactPositives.includes(norm)) return true

  const words = norm.split(/\s+/)
  if (words.includes('photo') && words.includes('hai') && !words.includes('nahi') && !words.includes('nhi')) {
    return true
  }
  if ((words.includes('attach') || words.includes('upload')) && !words.includes('nahi') && !words.includes('nhi')) {
    return true
  }
  if (words.length <= 2 && (words.includes('haan') || words.includes('yes') || words.includes('sure'))) {
    return true
  }

  return false
}

export function isSkipOrNoAddress(text: string): boolean {
  if (isNegativeResponse(text)) return true
  const norm = normalizeInput(text)
  const skipPhrases = [
    'pata nahi', 'nahi pata', 'dont know', "don't know", 'not known',
    'location nahi pata', 'address nahi hai', 'unknown', 'not now',
    'baad me', 'baad mein', 'n/a', 'na'
  ]
  return skipPhrases.includes(norm)
}

export function isConfirmationSubmit(text: string): boolean {
  const norm = normalizeInput(text)
  const confirmWords = [
    'submit', 'confirm', 'haan', 'yes', 'ha', 'theek hai', 'kar do',
    'ok', 'okay', 'done', 'bhejo', 'submit karo', 'proceed', 'sab theek hai'
  ]
  return confirmWords.includes(norm)
}

// ── Multi-Language Message Generator ──────────────────────────────────────────

export function getLocalizedMessage(
  key: string,
  lang: AppLanguage,
  params: { problem?: string; dept?: string; address?: string; count?: number } = {}
): string {
  const { problem = '', dept = '', address = '', count = 0 } = params

  switch (key) {
    case 'ATTACHMENT_QUESTION':
      if (lang === 'ENGLISH') {
        return `Understood. "${problem}" — this will be routed to ${dept}. Would you like to add an attachment (photo/video)?`
      }
      if (lang === 'HINDI') {
        return `ठीक है। "${problem}" — यह ${dept} को भेजा जाएगा। क्या आप कोई फोटो या वीडियो जोड़ना चाहते हैं?`
      }
      return `Theek hai. "${problem}" — yeh ${dept} ko bheja jaayega. Koi attachment (photo/video) add karna chahein?`

    case 'ATTACHMENT_SKIPPED_ASK_LOCATION':
      if (lang === 'ENGLISH') {
        return 'Proceeding without attachment. Please provide the location or address of the issue (or say "skip").'
      }
      if (lang === 'HINDI') {
        return 'ठीक है, बिना फोटो के आगे बढ़ते हैं। कृपया समस्या का स्थान या पता बताएं (या "skip" कहें)।'
      }
      return 'Theek hai, bina attachment ke aage badhte hain. Kripya samasya ka location ya address batayein (ya \'skip\' kahein agar nahi dena chahte).'

    case 'ATTACHMENT_UPLOAD_PROMPT':
      if (lang === 'ENGLISH') {
        return 'Please attach your photo or video using the paperclip (📎) icon below, then continue.'
      }
      if (lang === 'HINDI') {
        return 'कृपया नीचे दिए गए पेपरक्लिप (📎) आइकन से फोटो या वीडियो जोड़ें।'
      }
      return 'Kripya neeche diye gaye paperclip (📎) icon se photo ya video attach karein. Files attach karne ke baad bataiye ya Confirm & Submit karein.'

    case 'LOCATION_SKIPPED_SUMMARY':
      if (lang === 'ENGLISH') {
        return `Location skipped.\n\nComplaint Summary:\n• Issue: ${problem}\n• Department: ${dept}\n• Location: Not specified\n• Attachments: ${count}\n\nClick 'Confirm & Submit' or say 'submit' to lodge.`
      }
      if (lang === 'HINDI') {
        return `स्थान छोड़ दिया गया है।\n\nशिकायत सारांश:\n• समस्या: ${problem}\n• विभाग: ${dept}\n• स्थान: दर्ज नहीं\n• अटैचमेंट: ${count}\n\nदर्ज करने के लिए 'Confirm & Submit' दबाएं या 'submit' बोलें।`
      }
      return `Theek hai, location skip kar diya gaya hai.\n\nComplaint Summary:\n• Samasya: ${problem}\n• Department: ${dept}\n• Location: Not specified\n• Attachments: ${count}\n\nAb 'Confirm & Submit' dabayein ya 'submit' bolein.`

    case 'LOCATION_NOTED_SUMMARY':
      if (lang === 'ENGLISH') {
        return `Location noted: "${address}".\n\nComplaint Summary:\n• Issue: ${problem}\n• Department: ${dept}\n• Location: ${address}\n• Attachments: ${count}\n\nClick 'Confirm & Submit' or say 'submit' to lodge.`
      }
      if (lang === 'HINDI') {
        return `स्थान दर्ज कर लिया गया: "${address}"।\n\nशिकायत सारांश:\n• समस्या: ${problem}\n• विभाग: ${dept}\n• स्थान: ${address}\n• अटैचमेंट: ${count}\n\nदर्ज करने के लिए 'Confirm & Submit' दबाएं या 'submit' बोलें।`
      }
      return `Location note kar li gayi: "${address}".\n\nComplaint Summary:\n• Samasya: ${problem}\n• Department: ${dept}\n• Location: ${address}\n• Attachments: ${count}\n\nAb 'Confirm & Submit' dabayein ya 'submit' bolein.`

    case 'CANCEL_CONFIRMATION':
      if (lang === 'ENGLISH') {
        return 'Complaint draft has been cancelled. You can start a new complaint whenever you are ready.'
      }
      if (lang === 'HINDI') {
        return 'शिकायत ड्राफ्ट रद्द कर दिया गया है। आप जब चाहें नई शिकायत दर्ज कर सकते हैं।'
      }
      return 'Complaint draft cancel kar di gayi. Aap chahein to nayi complaint start kar sakte hain.'

    case 'RESET_CONFIRMATION':
      if (lang === 'ENGLISH') {
        return 'Reset complete. Please describe your new grievance.'
      }
      if (lang === 'HINDI') {
        return 'रीसेट हो गया। कृपया नई शिकायत बताएं।'
      }
      return 'Reset ho gaya. Kripya nayi samasya batayein.'

    case 'BACK_TO_PROBLEM':
      if (lang === 'ENGLISH') {
        return 'Returned to grievance description step. Please state your issue.'
      }
      if (lang === 'HINDI') {
        return 'समस्या विवरण पर वापस आ गए। कृपया अपनी शिकायत बताएं।'
      }
      return 'Problem description par wapas aa gaye. Kripya samasya batayein.'

    case 'BACK_TO_ATTACHMENT':
      if (lang === 'ENGLISH') {
        return `Returned to attachment step. Would you like to add a photo/video for "${problem}"?`
      }
      if (lang === 'HINDI') {
        return `अटैचमेंट स्टेप पर वापस आ गए। क्या आप "${problem}" के लिए फोटो/वीडियो जोड़ना चाहते हैं?`
      }
      return `Attachment step par wapas aa gaye. "${problem}" ke liye koi photo/video add karna chahein?`

    case 'BACK_TO_ADDRESS':
      if (lang === 'ENGLISH') {
        return 'Returned to location step. Please provide the location or address (or say "skip").'
      }
      if (lang === 'HINDI') {
        return 'स्थान स्टेप पर वापस आ गए। कृपया समस्या का स्थान या पता बताएं (या "skip" कहें)।'
      }
      return 'Location step par wapas aa gaye. Kripya address batayein (ya \'skip\' kahein).'

    case 'CHANGE_PROBLEM_PROMPT':
      if (lang === 'ENGLISH') {
        return 'Please describe your updated grievance.'
      }
      if (lang === 'HINDI') {
        return 'कृपया अपनी संशोधित शिकायत बताएं।'
      }
      return 'Kripya apni updated samasya batayein.'

    case 'CHANGE_ADDRESS_PROMPT':
      if (lang === 'ENGLISH') {
        return 'Please provide the new location or address (or say "skip").'
      }
      if (lang === 'HINDI') {
        return 'कृपया नया स्थान या पता बताएं (या "skip" कहें)।'
      }
      return 'Kripya naya location ya address batayein (ya \'skip\' kahein).'

    default:
      return 'Please continue.'
  }
}

// ── Initial Factory ───────────────────────────────────────────────────────────

export function createInitialConversation(lang: AppLanguage = 'HINGLISH'): ConversationContext {
  return {
    state: 'INITIAL_PROBLEM',
    draft: {
      title: '',
      description: '',
      department: '',
      department_id: 1,
      category: 'CIVIC_ISSUE',
      urgency: 2,
      address: null,
      ward_zone: null,
      hasAttachment: null
    },
    language: lang,
    pendingQuestion: 'Namaste! Apna problem record karein. Voice ya text mein bol sakte hain.'
  }
}

// ── Core Conversation State Transition Engine ─────────────────────────────────

export function processConversationTurn(
  currentContext: ConversationContext,
  rawInput: string,
  attachedFilesCount = 0
): ProcessInputResult {
  const input = (rawInput || '').trim()
  const { state, draft } = currentContext

  // Clone draft to maintain immutability
  const nextDraft: ComplaintDraft = { ...draft }

  // 1. Check for CANCEL command (Feature 2)
  if (isCancelCommand(input)) {
    const fresh = createInitialConversation(currentContext.language)
    const msg = getLocalizedMessage('CANCEL_CONFIRMATION', currentContext.language)
    return {
      nextContext: fresh,
      assistantMessage: msg,
      shouldClearFiles: true
    }
  }

  // 2. Check for RESET command (Feature 3)
  if (isResetCommand(input)) {
    const fresh = createInitialConversation(currentContext.language)
    const msg = getLocalizedMessage('RESET_CONFIRMATION', currentContext.language)
    return {
      nextContext: fresh,
      assistantMessage: msg,
      shouldClearFiles: true
    }
  }

  // 3. Check for BACK command (Feature 4)
  if (isBackCommand(input)) {
    switch (state) {
      case 'INITIAL_PROBLEM': {
        const msg = currentContext.language === 'ENGLISH'
          ? 'You are at the beginning of the complaint flow. Please state your issue.'
          : currentContext.language === 'HINDI'
            ? 'आप शिकायत के प्रारंभ में हैं। कृपया अपनी समस्या बताएं।'
            : 'Aap shuruat mein hain. Kripya apni samasya batayein.'
        return { nextContext: currentContext, assistantMessage: msg }
      }
      case 'ATTACHMENT_DECISION': {
        const msg = getLocalizedMessage('BACK_TO_PROBLEM', currentContext.language)
        return {
          nextContext: { ...currentContext, state: 'INITIAL_PROBLEM' },
          assistantMessage: msg
        }
      }
      case 'ATTACHMENT_UPLOAD': {
        const msg = getLocalizedMessage('BACK_TO_ATTACHMENT', currentContext.language, { problem: nextDraft.description })
        return {
          nextContext: { ...currentContext, state: 'ATTACHMENT_DECISION' },
          assistantMessage: msg
        }
      }
      case 'ADDRESS': {
        const msg = getLocalizedMessage('BACK_TO_ATTACHMENT', currentContext.language, { problem: nextDraft.description })
        return {
          nextContext: { ...currentContext, state: 'ATTACHMENT_DECISION' },
          assistantMessage: msg
        }
      }
      case 'FINAL_CONFIRMATION': {
        const msg = getLocalizedMessage('BACK_TO_ADDRESS', currentContext.language)
        return {
          nextContext: { ...currentContext, state: 'ADDRESS' },
          assistantMessage: msg
        }
      }
      default:
        return { nextContext: currentContext, assistantMessage: 'Previous step.' }
    }
  }

  // 4. Check for CHANGE PROBLEM command (Feature 5)
  if (isChangeProblemCommand(input)) {
    nextDraft.description = ''
    nextDraft.title = ''
    nextDraft.department = ''
    nextDraft.department_id = 1
    const msg = getLocalizedMessage('CHANGE_PROBLEM_PROMPT', currentContext.language)
    return {
      nextContext: {
        ...currentContext,
        state: 'INITIAL_PROBLEM',
        draft: nextDraft
      },
      assistantMessage: msg
    }
  }

  // 5. Check for CHANGE ADDRESS command (Feature 5)
  if (isChangeAddressCommand(input)) {
    nextDraft.address = null
    const msg = getLocalizedMessage('CHANGE_ADDRESS_PROMPT', currentContext.language)
    return {
      nextContext: {
        ...currentContext,
        state: 'ADDRESS',
        draft: nextDraft
      },
      assistantMessage: msg
    }
  }

  // ---------------------------------------------------------------------------
  // STATE MACHINE TURNS
  // ---------------------------------------------------------------------------

  switch (state) {
    // -------------------------------------------------------------------------
    // 1. INITIAL_PROBLEM: Citizen states their civic problem
    // -------------------------------------------------------------------------
    case 'INITIAL_PROBLEM': {
      if (!input || input.length < 3) {
        const reprompt = currentContext.language === 'ENGLISH'
          ? 'Please describe your grievance in a little more detail.'
          : currentContext.language === 'HINDI'
            ? 'कृपया अपनी समस्या थोड़ा विस्तार से बताएं।'
            : 'Kripya apni samasya thoda detail mein batayein — voice se bolein ya type karein.'
        return {
          nextContext: {
            state: 'INITIAL_PROBLEM',
            draft: nextDraft,
            language: currentContext.language,
            pendingQuestion: reprompt
          },
          assistantMessage: reprompt
        }
      }

      // Detect language from initial grievance text (Feature 1)
      const detectedLang = detectLanguage(input, currentContext.language)

      // Set the pristine complaint description
      nextDraft.description = input
      nextDraft.title = input.slice(0, 60)

      // Detect department from the actual problem
      const dept = detectDeptWithId(input)
      nextDraft.department = dept.name
      nextDraft.department_id = dept.id
      nextDraft.category = dept.category

      const nextQuestion = getLocalizedMessage('ATTACHMENT_QUESTION', detectedLang, {
        problem: input,
        dept: dept.name
      })

      return {
        nextContext: {
          state: 'ATTACHMENT_DECISION',
          draft: nextDraft,
          language: detectedLang,
          pendingQuestion: nextQuestion,
          lastUserResponse: input
        },
        assistantMessage: nextQuestion
      }
    }

    // -------------------------------------------------------------------------
    // 2. ATTACHMENT_DECISION: Answering whether an attachment is required
    // -------------------------------------------------------------------------
    case 'ATTACHMENT_DECISION': {
      const activeLang = currentContext.language

      // 2A. Check for negative attachment responses (nhi, nahi, no, skip, etc.)
      if (isNegativeResponse(input)) {
        nextDraft.hasAttachment = false
        // CRITICAL: NEVER append "nhi" to description!
        // nextDraft.description remains the pristine initial problem!

        if (nextDraft.address) {
          const summary = getLocalizedMessage('LOCATION_NOTED_SUMMARY', activeLang, {
            problem: nextDraft.description,
            dept: nextDraft.department,
            address: nextDraft.address,
            count: attachedFilesCount
          })
          return {
            nextContext: {
              state: 'FINAL_CONFIRMATION',
              draft: nextDraft,
              language: activeLang,
              pendingQuestion: summary,
              lastUserResponse: input
            },
            assistantMessage: summary
          }
        }

        const locationQuestion = getLocalizedMessage('ATTACHMENT_SKIPPED_ASK_LOCATION', activeLang)
        return {
          nextContext: {
            state: 'ADDRESS',
            draft: nextDraft,
            language: activeLang,
            pendingQuestion: locationQuestion,
            lastUserResponse: input
          },
          assistantMessage: locationQuestion
        }
      }

      // 2B. Check for positive attachment responses (haan, yes, photo hai, etc.)
      if (isPositiveResponse(input)) {
        nextDraft.hasAttachment = true
        // CRITICAL: NEVER append "haan" to description!

        const uploadPrompt = getLocalizedMessage('ATTACHMENT_UPLOAD_PROMPT', activeLang)
        return {
          nextContext: {
            state: 'ATTACHMENT_UPLOAD',
            draft: nextDraft,
            language: activeLang,
            pendingQuestion: uploadPrompt,
            lastUserResponse: input
          },
          assistantMessage: uploadPrompt,
          shouldOpenAttachmentPicker: true
        }
      }

      // 2C. User provided an elaboration / clarification instead of yes/no
      // e.g. "and wires are sparking"
      nextDraft.description = `${nextDraft.description}, ${input}`
      nextDraft.title = nextDraft.description.slice(0, 60)

      // Re-evaluate department on elaboration
      const updatedDept = detectDeptWithId(nextDraft.description)
      nextDraft.department = updatedDept.name
      nextDraft.department_id = updatedDept.id

      const reAsk = getLocalizedMessage('ATTACHMENT_QUESTION', activeLang, {
        problem: nextDraft.description,
        dept: nextDraft.department
      })

      return {
        nextContext: {
          state: 'ATTACHMENT_DECISION',
          draft: nextDraft,
          language: activeLang,
          pendingQuestion: reAsk,
          lastUserResponse: input
        },
        assistantMessage: reAsk
      }
    }

    // -------------------------------------------------------------------------
    // 3. ATTACHMENT_UPLOAD: Waiting for file selection or skip
    // -------------------------------------------------------------------------
    case 'ATTACHMENT_UPLOAD': {
      const activeLang = currentContext.language

      if (isNegativeResponse(input) || input.toLowerCase().includes('skip')) {
        nextDraft.hasAttachment = false
        const locationQuestion = getLocalizedMessage('ATTACHMENT_SKIPPED_ASK_LOCATION', activeLang)
        return {
          nextContext: {
            state: 'ADDRESS',
            draft: nextDraft,
            language: activeLang,
            pendingQuestion: locationQuestion,
            lastUserResponse: input
          },
          assistantMessage: locationQuestion
        }
      }

      const locationQuestion = getLocalizedMessage('ATTACHMENT_SKIPPED_ASK_LOCATION', activeLang)
      return {
        nextContext: {
          state: 'ADDRESS',
          draft: nextDraft,
          language: activeLang,
          pendingQuestion: locationQuestion,
          lastUserResponse: input
        },
        assistantMessage: locationQuestion
      }
    }

    // -------------------------------------------------------------------------
    // 4. ADDRESS: Location / Address inquiry
    // -------------------------------------------------------------------------
    case 'ADDRESS': {
      const activeLang = currentContext.language

      // 4A. User explicitly skips or has no address
      if (isSkipOrNoAddress(input)) {
        nextDraft.address = null
        // DO NOT append "skip" or "nhi" to description!

        const summary = getLocalizedMessage('LOCATION_SKIPPED_SUMMARY', activeLang, {
          problem: nextDraft.description,
          dept: nextDraft.department,
          count: attachedFilesCount
        })

        return {
          nextContext: {
            state: 'FINAL_CONFIRMATION',
            draft: nextDraft,
            language: activeLang,
            pendingQuestion: summary,
            lastUserResponse: input
          },
          assistantMessage: summary
        }
      }

      // 4B. User provided an address/location (e.g. "Sector 4", "MG Road, Rajwada")
      // CRITICAL: Store in draft.address ONLY, NEVER append to draft.description!
      nextDraft.address = input

      const summary = getLocalizedMessage('LOCATION_NOTED_SUMMARY', activeLang, {
        problem: nextDraft.description,
        dept: nextDraft.department,
        address: input,
        count: attachedFilesCount
      })

      return {
        nextContext: {
          state: 'FINAL_CONFIRMATION',
          draft: nextDraft,
          language: activeLang,
          pendingQuestion: summary,
          lastUserResponse: input
        },
        assistantMessage: summary
      }
    }

    // -------------------------------------------------------------------------
    // 5. FINAL_CONFIRMATION: User approves final submission
    // -------------------------------------------------------------------------
    case 'FINAL_CONFIRMATION': {
      const activeLang = currentContext.language

      if (isConfirmationSubmit(input)) {
        const subMsg = activeLang === 'ENGLISH'
          ? 'Submitting complaint, please wait...'
          : activeLang === 'HINDI'
            ? 'शिकायत दर्ज की जा रही है, कृपया प्रतीक्षा करें...'
            : 'Complaint submit ho rahi hai, kripya intezar karein...'
        return {
          nextContext: {
            state: 'SUBMITTING',
            draft: nextDraft,
            language: activeLang,
            pendingQuestion: 'Submitting...'
          },
          assistantMessage: subMsg,
          shouldSubmit: true
        }
      }

      const reminder = activeLang === 'ENGLISH'
        ? `To submit your grievance, click 'Confirm & Submit' or say 'submit'.\n(Say 'back' to change details, or 'cancel' to abort).`
        : activeLang === 'HINDI'
          ? `शिकायत दर्ज करने के लिए 'Confirm & Submit' दबाएं या 'submit' बोलें।\n(विवरण बदलने के लिए 'back' या रद्द करने के लिए 'cancel' कहें)।`
          : `Complaint submit karne ke liye 'Confirm & Submit' button dabayein ya 'submit' bolein.\n(Agar badlav karna hai to 'back' kahein, ya 'cancel' kahein).`

      return {
        nextContext: {
          state: 'FINAL_CONFIRMATION',
          draft: nextDraft,
          language: activeLang,
          pendingQuestion: reminder,
          lastUserResponse: input
        },
        assistantMessage: reminder
      }
    }

    default: {
      return {
        nextContext: currentContext,
        assistantMessage: currentContext.pendingQuestion || 'Please continue.'
      }
    }
  }
}
