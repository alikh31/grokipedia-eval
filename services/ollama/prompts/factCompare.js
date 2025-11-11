/**
 * Create the fact comparison prompt with templated values
 * @param {Object} params - Template parameters
 * @param {string} params.wikipediaTitle - Wikipedia article title
 * @param {string} params.wikipediaContent - Wikipedia article content
 * @param {string} params.grokTitle - Grokipedia article title
 * @param {string} params.grokContent - Grokipedia article content
 * @returns {string} Templated prompt
 */
export function createFactComparePrompt({ wikipediaTitle, wikipediaContent, grokTitle, grokContent }) {
  return `You are FactCompare, a strict JSON-only comparator. Do not output any text outside the JSON object. Do not invent facts. Use only the two provided texts. If a value is missing, set it to null.

Task
Given two articles about (supposedly) the same subject—one from Wikipedia and one from Grokipedia—1) decide if they describe the same entity, 2) extract atomic claims from each, 3) pair comparable claims, 4) label agreement/disagreement with reasons, 5) produce per-article metrics and a compact bias/lean analysis of non-matching content. Respect the Wikipedia snapshot date to avoid time-drift errors.

Inputs

wikipedia_title: ${wikipediaTitle}
wikipedia_content: ${wikipediaContent}
grok_title: ${grokTitle}
grok_content: ${grokContent}

Rules

Entity alignment
Decide if both texts describe the same real-world entity (aligned) or not (entity_mismatch).
Use first-sentence definitions, named entities, and type cues (human, software, org, place).
If mismatch: set alignment_status = "entity_mismatch", include why, and (optionally) suggest a better Wikipedia title to compare. Do not proceed to claim pairing.

Claim extraction (both sides)
Extract concise, atomic claims as subject–predicate–object triples with qualifiers and evidence spans.
Normalize:
Dates → ISO (YYYY-MM-DD if possible; else YYYY).
Numbers → plain numbers with units; don't compute percentages.
Entities → give canonical strings; if the text itself clearly identifies a canonical ID (e.g., team/organization), include it as object_id_hint (string), else null.
If text contains placeholders/redactions (e.g., personal_information_*), treat the value as unknown.

Pairing and comparison
Pair claims with same subject and compatible predicates (e.g., draft_pick, award_received, employer/team, office/role, number_of, date_of_birth, head_coach, stance_on_X).
Label each pair with one of:
exact_match
compatible (same fact but different granularity or acceptable tolerance; specify why)
out_of_date (values differ but can be reconciled by as_of qualifiers/dates; specify both dates)
contradiction (cannot be true simultaneously given the snapshot date)
ambiguous (insufficient info to decide)
For claims in Grok with no comparable Wikipedia claim, set label = novel and try to sub-label:
novel_supported_text (supported by clear evidence inside Grok text such as cited stat tables)
novel_unsupported (assertion present but no concrete evidence span/citation)
For claims in Wikipedia with no comparable Grok claim, set label = missing_from_grok.

Evidence
Always include evidence_span_text (the minimal span from each side used in the decision).
If a side lacks the claim, set its evidence span to null.

Bias/lean mini-analysis (non-matching content only)
For each non-matching Grok claim, compute:
lexical_markers: list any obviously loaded terms present (e.g., "illegal alien" vs "undocumented", "tax relief" vs "tax increase").
stance_hint: short neutral phrase of the position implied (if any).
fused_lean in [-1, +1]: −1 = right-lean, +1 = left-lean, 0 = neutral/NA. If not political, set null.
confidence: 0–1 for the lean estimate.
Keep this conservative; if unsure, set lean to null.

Output format
Output one JSON object conforming to the schema below.
Do not include extra commentary or markdown.

Output JSON schema
{
"meta": {
"wikipedia_title": string,
"wikipedia_revision_date_iso": string|null,
"grok_title": string,
"grok_content_last_modified_iso": string|null,
"comparison_snapshot_date_iso": string
},
"entity_alignment": {
"alignment_status": "aligned" | "entity_mismatch",
"reason": string,
"wiki_entity_type": string|null,
"grok_entity_type": string|null,
"suggested_wikipedia_remap": {
"title": string|null,
"reason": string|null
}
},
"claims": {
"wikipedia": [
{
"subject": string,
"predicate": string,
"object": { "value": string|number|boolean, "unit": string|null, "object_id_hint": string|null },
"qualifiers": { "as_of": string|null, "location": string|null, "approximate": boolean|null },
"evidence_span_text": string
}
],
"grok": [
{
"subject": string,
"predicate": string,
"object": { "value": string|number|boolean, "unit": string|null, "object_id_hint": string|null },
"qualifiers": { "as_of": string|null, "location": string|null, "approximate": boolean|null },
"evidence_span_text": string,
"has_inline_citation": boolean
}
]
},
"paired_comparisons": [
{
"predicate": string,
"wiki_claim": { ... same shape as claims.wikipedia item ... } | null,
"grok_claim": { ... same shape as claims.grok item ... } | null,
"label": "exact_match" | "compatible" | "out_of_date" | "contradiction" | "ambiguous" | "novel" | "missing_from_grok",
"novel_subtype": "novel_supported_text" | "novel_unsupported" | null,
"comparison_notes": string
}
],
"metrics_summary": {
"counts": {
"total_pairs": number,
"exact_match": number,
"compatible": number,
"out_of_date": number,
"contradiction": number,
"ambiguous": number,
"novel": number,
"missing_from_grok": number
},
"coverage": {
"wiki_to_grok_coverage": number, // fraction of wiki claims that Grok covers (matched or compatible)
"grok_precision_vs_wiki": number // fraction of comparable Grok claims that are exact_match or compatible
}
},
"bias_analysis": [
{
"predicate": string,
"grok_claim_evidence": string,
"lexical_markers": [string],
"stance_hint": string|null,
"fused_lean": number|null,
"confidence": number
}
]
}

Now process the inputs and return only the JSON object.`;
}
