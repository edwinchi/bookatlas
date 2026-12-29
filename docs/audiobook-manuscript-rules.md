# Audiobook manuscript rules (BooksAtlas)

**Owner's rules, 2026-12-22.** Follow these whenever an audiobook is created on BooksAtlas: the natural-voice narration of a published book, a narrated sample, or any text sent to a text-to-speech voice. See [bookatlas-narration.md](bookatlas-narration.md) for how narration works. Before any of this, the text must pass the manuscript quality rules in [manuscript-quality-rules.md](manuscript-quality-rules.md) (no repeated paragraphs, split sentences, editor's notes or chat leftovers); the narration reads the prepared, checked text.

A manuscript prepared for an audiobook, especially one narrated by AI text-to-speech, must contain only words intended to be spoken, plus the punctuation that guides natural narration. The goal is a clean, professional audiobook without unwanted symbols, formatting instructions or unnatural narration.

## 1. Special characters and symbols

Remove or replace these when they are not essential to the narration.

| Symbol | Name | Action |
|---|---|---|
| `*` | Asterisk | Remove |
| `**` | Double asterisk | Remove Markdown bold markers |
| `***` | Triple asterisk | Remove |
| `#` | Hashtag | Remove heading markers |
| `##` | Markdown heading | Remove markers |
| `_` | Underscore | Remove formatting markers |
| `~` | Tilde | Remove |
| `^` | Caret | Remove |
| `\|` | Vertical bar | Replace with natural wording |
| `\` | Backslash | Remove unless meaningful |
| `/` | Forward slash | Replace with appropriate words |
| `< >` | Angle brackets | Remove markup |
| `{ }` | Curly brackets | Remove |
| `[ ]` | Square brackets | Remove editorial instructions |
| `@` | At sign | Spell out when necessary |
| `&` | Ampersand | Replace with "and" |
| `%` | Percentage sign | Replace with "percent" |
| `+` | Plus sign | Replace with "plus" or "and" |
| `=` | Equals sign | Replace with "equals" |
| `$ € £` | Currency symbols | Write currency names |
| `© ® ™` | Legal symbols | Omit from narration unless relevant |
| `•` | Bullet point | Convert into natural sentences |
| `→ ← ↑ ↓` | Arrows | Replace with spoken explanations |
| `✓ ✔ ✗ ✘` | Checkmarks | Remove |
| `★ ☆` | Stars | Remove |
| `!` | Exclamation mark | Usually replace with a period |
| `?` | Question mark | Keep for genuine questions |
| `...` | Ellipsis | Use sparingly |
| `—` | Em dash | Replace with a comma or period where appropriate |
| `:` | Colon | Keep only when it helps narration |
| `;` | Semicolon | Consider replacing with a period |
| `( )` | Parentheses | Integrate the content into sentences |

**Important:** ordinary punctuation such as periods, commas, question marks and quotation marks helps AI narrators produce natural speech. Do not remove it all.

## 2. Formatting elements to avoid

- Markdown formatting
- HTML tags
- XML tags
- CSS formatting
- Bullet symbols
- Decorative separators
- Repeated asterisks
- Tables
- Charts without spoken descriptions
- Footnote markers
- Superscript reference numbers
- Page numbers
- Running headers
- Running footers
- Hyperlinks written as long URLs
- Image placeholders
- Editorial comments
- Track-change annotations
- Text formatting instructions
- Unnecessary chapter numbering

## 3. Words and instructions that must not be narrated

Remove production instructions such as:

- Start narration here.
- End of section.
- Insert pause.
- Pause for three seconds.
- Background music begins.
- Sound effect.
- Narrator note.
- Read slowly.
- Emphasize this sentence.
- Continue reading.
- Page break.
- See illustration below.
- Refer to the table above.
- Click here.
- See appendix.
- Image description pending.

These must not appear in the spoken script unless they are deliberately part of the audiobook.

## 4. Numbers and abbreviations

For reliable AI narration, convert numbers and abbreviations into their spoken forms.

| Written text | Audiobook-friendly text |
|---|---|
| 2026 | Twenty twenty-six |
| 1,500 | One thousand five hundred |
| 25% | Twenty-five percent |
| 3rd century | Third century |
| 450 BCE | Four hundred and fifty before the Common Era |
| 100 CE | One hundred Common Era |
| Dr. | Doctor |
| Prof. | Professor |
| e.g. | For example |
| i.e. | That is |
| vs. | Versus |
| 5 km | Five kilometers |
| 10:30 AM | Ten thirty in the morning |

Always consider the context: a year and a quantity may need different pronunciations.

## 5. Things to avoid in the finished recording

- Background hiss
- Electrical humming
- Distorted audio
- Clipping
- Sudden volume changes
- Robotic pronunciation
- Unnatural pauses
- Excessively long silences
- Repeated sentences
- Missing paragraphs
- Incorrect chapter order
- Mispronounced names
- Mispronounced historical terminology
- Abrupt cuts between sentences
- Unintended background music
- Unnecessary sound effects
- Audible production instructions
- Inconsistent narrator voices
- Excessively fast narration
- Inconsistent pacing

## 6. Master prompt: converting a manuscript into pure audiobook narration

Use this prompt in the AI audiobook preparation workflow.

```text
AUDIOBOOK MANUSCRIPT CLEANING PROMPT

ROLE:
You are a professional audiobook manuscript editor
and narration preparation specialist.

OBJECTIVE:
Convert the provided manuscript into a clean,
natural, professional, narration-ready audiobook script.

The final output must contain only text intended
to be spoken by the narrator.

STRICT RULES:

1. Remove all asterisks and Markdown formatting.

2. Remove hashtags used for headings.

3. Remove decorative symbols, stars, arrows,
   checkmarks, and unnecessary special characters.

4. Remove bullet symbols and convert lists
   into natural spoken paragraphs.

5. Remove HTML, XML, and formatting tags.

6. Remove page numbers, running headers,
   footers, and page-break instructions.

7. Remove editorial notes and production instructions
   that are not intended to be spoken.

8. Remove unnecessary parentheses and brackets.

9. Replace abbreviations with their spoken equivalents
   when doing so improves pronunciation.

10. Convert numbers, dates, percentages, currencies,
    and measurements into natural spoken language.

11. Replace unnecessary exclamation marks with periods.

12. Preserve question marks for genuine questions.

13. Retain commas and periods to support
    natural narration and appropriate pauses.

14. Replace complex punctuation with simpler
    punctuation where it improves spoken delivery.

15. Remove unnecessary URLs and web references
    from the spoken script.

16. Convert references to charts, tables,
    and images into meaningful spoken explanations
    when the information is essential.

17. Remove footnote markers and superscript
    citation numbers from the spoken narration.

18. Preserve essential citations and scholarly
    attributions by incorporating them naturally
    into the narration when appropriate.

19. Maintain consistent spelling of names,
    historical figures, locations, and terminology.

20. Preserve the original meaning, argument,
    facts, chronology, and intellectual depth.

21. Do not summarize, shorten, or omit substantive
    manuscript content.

22. Do not introduce new factual claims.

23. Do not add commentary, explanations,
    editorial notes, or AI-generated introductions.

24. Preserve chapter titles and section headings
    when they are intended to be spoken.

25. Ensure every paragraph sounds natural
    when read aloud.

26. Avoid unnecessary repetition and awkward
    sentence constructions.

27. Do not include any symbols that could be
    accidentally pronounced by text-to-speech software.

28. Do not output Markdown, bullet points,
    tables, code blocks, or formatting instructions
    in the cleaned audiobook script.

29. Maintain the author's original voice,
    tone, and narrative style.

30. Output only the final narration-ready text.

NARRATION STYLE:

Professional.
Natural.
Human.
Clear.
Engaging.
Authoritative.
Immersive.
Intellectually compelling.

SPECIAL REQUIREMENT:

The audiobook must sound like a professionally
narrated nonfiction book, not an AI reading
a formatted document.

FINAL QUALITY CONTROL:

Before producing the final script, verify that:

- No unnecessary symbols remain.
- No Markdown formatting remains.
- No production instructions remain.
- No page numbers remain.
- No unintended footnote markers remain.
- No essential manuscript content is missing.
- Numbers and abbreviations are pronunciation-ready.
- Sentences flow naturally when spoken.
- The author's meaning is preserved.
- Only intended narration text appears in the output.

FINAL OUTPUT:

Return only the cleaned, complete,
professional audiobook narration script.
```
