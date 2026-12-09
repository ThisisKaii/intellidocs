# Manuscript revisions: what changed in v3

**Files**
- `IntelliDocs_Manuscript_Final_v3.docx`: the edited manuscript. `IntelliDocs_Manuscript_Final_v2.docx` is untouched.
- `IntelliDocs_Manuscript_Final_v3.pdf`: exported from the v3 docx with Word, 346 pages.
- Checklist this was done from: `REVISION_CHECKLIST.md`.
- Figure sources: `figures/chapter_3/*.py`, rendered at print resolution; screenshots are in `figures/chapter_3/screens/v3/`.

Nothing is left to fill in: the last `[CONFIRM: …]` placeholders (the developer of the 5 new modules) now read "Asingua, Joshua" (December 9).

## 1. Fill in

Nothing left.

## 1a. Filled in on December 4

- **Sampling:** convenience sampling. The Google Form was shared online, and the UCLM students who were available and willing answered it. All valid responses came from undergraduate students; Chapter III now says faculty were invited but none were among the valid responses, and Recommendation 6 (Faculty Evaluation) proposes surveying them.
- **Survey:** answered on Google Forms from September 20 to November 11, 2026 (first and last timestamps in the responses sheet).
- **Data cleaning:** 406 responses received; 299 excluded: 53 whose records were incomplete or unavailable at the time of analysis, 32 that gave the same rating to every item, and 214 that failed 4 or more of the 8 validity-check pairs (agreeing with both statements of a pair or disagreeing with both; Neutral on both counts as consistent). 107 valid responses analysed. Chapter IV (profile, Tables 35–39, Figures 92–99), the Abstract, the Conclusion, the Recommendations and the Translational Research were recomputed from the 107 (see `survey/`). With the 107, the Problems section (PEEP) is Neutral overall (3.39) although each positively worded problem is Agree, and no mechanism or feature item reaches Strongly Agree; the text says so.
- **Gantt chart:** rebuilt from the team's workbook (IntelliDocs_Gantt_Chart-v7.xlsx): May 4 – December 4, 2026, with its 32 tasks and leads. The old redraw had copied the 2025 dates of the blurry v2 picture.
- **DistilBERT:** 99.27% validation accuracy (macro-F1 93.2%) on 8,619 held-out blocks; the INT8 model the app serves scored 99.32%.
  - The model was not retrained. Its September run was reproduced exactly (formatting_examples_merged.csv, --max-rows 150000: 57,460 rows, 48,841 / 8,619), and the saved model was scored on that validation split.
- **References: 13, every one from 2022 or later**, checked against Crossref, the ACL Anthology, AAAI, PVLDB and Europe PMC:
  - **Corrected:**
    - CoEdIT appeared in Findings of EMNLP 2023, not ACL.
    - Cornet appeared in Proc. VLDB 16(10), with a corrected title.
    - DocEdit now has its pages and DOI.
    - DocEdit-v2 has its correct title (EMNLP 2024).
    - LaMP now has its pages and DOI.
    - EasyEdit is 2024 (ACL demos), not 2023, with all 14 authors.
  - **Pre-2022 sources replaced with verified 2022+ ones:**
    - Zon et al. (2021) and Jiang et al. (2019) → **Clotworthy et al. (2023)**, BMC Medicine. The cost sentence now uses its figures: about US$230 million lost to reformatting in 2021, and about US$2.5 billion over 2022–2030 (302 journals reviewed).
    - Miraz et al. (2021) → **Mathur et al. (2023)**: complex edits require expertise many users lack.
    - Barrot et al. (2021) → **Samortin et al. (2022)**, on remote learning and the digital divide in the Philippines.
    - The Agile Manifesto (2001) → **David & Gelbard (2023)**, Empirical Software Engineering.
    - Jebb et al. (2021), which also had no entry → **Doe et al. (2022)**, on Likert items.
  - **Removed as not verifiable:**
    - Stede & Marfurt (2022): its DOI belongs to another paper.
    - Lawve.ai (2026): it doesn't exist.
    - Sevilla & Zulueta (2021): not found.
    - KnowledgeHut (2021): neither the quote nor the date could be found.
  - **Uncited after the swap:** the claims no source supports now stand without a citation:
    - formatting is "stressful"
    - generic tools add burden
    - professionals format by hand
  - Every citation has an entry and every entry is cited.
- **Business Model Canvas:** still Figure 10, redrawn in the black-and-white grid of the adviser's ARCHEIA sample.
  - Plain, system-accurate blocks.
  - Revenue Streams: the Basic (₱99) and Pro (₱249) subscriptions per 30 days.
- **Roadmap:** redrawn in the sample's style: a winding road, a pin per stop, P1–P5 in 2026 and the 2027 expansion.

## 1b. Checked against the system (December 5)

**What matched:**
- **Database chapter:** the 22 tables the app queries are exactly the data dictionary's, column for column.
- **DuckDB:** both tables match the code.
- **Chapter II:** every feature claimed for IntelliDocs is in the code.
- **Figures:** the figures redrawn from code match, and the user-guide screens show the current UI.

**Fixed:**
- **Redis:** added `signup:user:{email}` and `confirm-account:{email}` to the table and to the Redis design figure.
- **Features the text left out:**
  - The scope now names the IEEE copy.
  - "Edit Document Content" now names slash commands, document tabs, captions, citations, generated tables of contents, and the IEEE tools (convert, restructure, two-column draft, print preview).
  - New requirement: "Learn Formatting Habits", including the learning summary.
- **List of Modules:**
  - New "Academic Writing Tools" module (developer: Asingua, Joshua):
    - Document Tabs, Captions, Citations and Bibliography, Table of Contents and Lists
    - Equations, Header and Footer, IEEE Layout Tools, Import from Google Drive, Slash Commands
  - "Formatting Profile Page" is now "Learning Summary".
- **"Comment" share access:**
  - Commenting exists only in the hidden professor workflow, so the app now offers View or Edit.
  - The manuscript says "view or edit" in:
    - the Share Document requirement and use case
    - the DOCUMENT_SHARES table
    - the Share Document use case model
    - the functional decomposition
  - Figure 75 was retaken.
- **Figure 67 (Formatting Presets):** retaken with the current sidebar.

## 2. What was edited

**Objectives and Chapter I**
- **General objective and specific objective 2.4** (Chairman #2): reworded to "recording accepted and rejected suggestions as labeled feedback and periodically retraining a per-user prediction model". There is no "reinforcement learning" any more.
- **Scope:** now covers sign-up confirmation, the sign-in code on new devices, collaboration, version history, originality, citations, and the Free/Basic/Pro plans.
- **Limitations** (Chairman #3):
  - "Single-user" is gone.
  - Added: online only, and the limit that sequence learning looks only at the last 5 actions in the same type of document.
- **Definition of Terms:**
  - Removed: Embedding.
  - Corrected: Google Drive, Hybrid Machine Learning, Neural Network.
  - Added 7 terms: DistilBERT, Email Verification Code, Logistic Regression, Random Forest, Remembered Device, Subscription Plan, Version Snapshot.

**Abstract** (Panel 1)
- Added a findings and conclusion paragraph: 107 valid of 406 received, grand means 3.96 / 3.39 / 3.50 / 3.49, and the top features.
- Described the prediction engine as it is built.

**Chapter II**
- Removed the "User Outcomes & Productivity Benefits" RRL (your addition), and the matrix row of the same name (Chairman #4).
- Fixed the matrix's swapped author labels: DocEdit = Mathur, DocEdit-v2 = Suri, CoEdIT = Raheja.
- "User Transparency" now describes what the app shows (Panel 2).
- "Reinforcement-based" is now supervised retraining.
- Removed "keystroke logging" from the conceptual framework text.

**Chapter III**
- **Research Respondents:** added N and survey details. A new Data Cleaning paragraph covers the 299 exclusions (53 unavailable, 32 straight-lined, 214 failing 4+ validity-check pairs), reverse scoring, the program standardization, and the 82/66 open-ended answers (Panel 1). The faculty sentence now says faculty were invited but none were among the valid responses.
- **Tense:** ethics, testing and evaluation are in the past tense. Datasets are named for what they train.
- **Program Workflow:** Register → Confirm email → Login → code on a new device → Dashboard; Google skips the confirmation. Figure 11 is renamed "(User)" and the Professor workflow figure is deleted.
- **New "Machine Learning Models" subsection, in text with no table, as you asked** (Panel 1):
  - the prediction steps: rules → Random Forest (200 trees) → DistilBERT → per-user Random Forest blended with `min(0.6, n/(n+20))` + LSTM (last 5 actions, 0.7/0.3)
  - the features and the labeled feedback loop
  - the grammar and spelling models
  - measured results: base Random Forest 99.9% (rule agreement, explained), compliance style Random Forest 96.86%, next-style LSTM 86.86%, grammar precision 95.8% / recall 24.9%, spelling detection 96.0%
- **Use cases:**
  - The actors are the User and the Administrator.
  - Rewritten to match the system: Authenticate Account (confirmation code, device code, Google); Track Behavior (no anomaly flagging); Use AI Assistant (no translation, the real tools); Manage Users (no add/invite/deactivate).
  - Review Document is deleted.
  - Four new use cases with step tables: Manage Subscription, View Version History, Share Document, Check Originality.
  - **Format and alignment (Panel 2):** all 14 use cases now share one layout:
    - every label line has the colon at 1.75 in and the text at 2 in, with wrapped lines under the text and 1.5 spacing
    - every caption reads "Figure N: **System Use Case Model - …**"
    - every Steps table has the same columns, header and single-spaced cells
    - every model diagram is placed at the same width, so their text is the same size (Figure 28 had been half again larger)
- **Storyboard:**
  - Login and Register follow the new flow; the button is "Create account".
  - My Documents no longer claims confidence scores.
  - The editor is TipTap; suggestions are accepted with Ctrl+Enter or Accept; auto-save goes through the API with live co-editing.
  - Screens renumbered 1–7.
- **Database:**
  - A plain paragraph each on Supabase, Redis and DuckDB (Panel 2).
  - Removed from the data dictionary: CLASS_ENROLLMENTS, DOCUMENT_COMMENTS, DOCUMENT_REVIEWS, PLAGIARISM_SCANS, PLAGIARISM_MATCHES.
  - FOLDERS without its class columns; ROLES and USER_PROFILES without professor and with the plan values.
  - DOCUMENT_VERSIONS gains edited_by and contributors. New TRUSTED_DEVICES table. New Redis keys.
- **Network:** "Pal-AI" is now IntelliDocs; removed the leftover instruction sentence; fixed "Toplogy".
- **Functional requirements:**
  - Authenticate Account now includes the codes.
  - Removed "track changes" and "find-and-replace", which the editor doesn't have.
  - Added Manage Subscription, Manage Version History, Share Document, Check Originality and Save to Google Drive.
  - Security mentions the email codes and 2FA.
- **List of Modules:** no Professor column and no Comments/Review modules; 4 new modules added.
- **User Guide:** the steps for registration, login, profile menu, security, academic verification, plan & billing and history are rewritten. The duplicate step 14 is fixed.

**Chapter IV, Conclusion, Recommendations**
- **Intro:** rewritten; it had been copied from Chapter III.
- **Respondents:** stated as the 107 valid undergraduate respondents. "Figure 390" is fixed.
- **Related literature** (Panel 1): 1–2 sentences of support after Tables 39–43, citing Chapter II.
- **New "Performance of the Prediction Models" section** answering objective 2. It refers to the Chapter III section rather than a table.
- **Software Testing Results:** 112 unit and 13 integration cases, all passed, instead of "pending". UAT is left as it was.
- **Conclusion:** written per objective.
- **Recommendations:** citations, the originality check and version history are no longer listed as future work, because they exist. Added 6. Faculty Evaluation.

**References**
- Removed 13 entries:
  - 4 that couldn't be verified: Heo, Park, Singh P., Zamani
  - 9 that were never cited: Akiki, Aksu, Amin, Findlater, Jung, Kulkarni, Li, Mensh, Shu
- Wrote out the "et al." author lists in full, as APA 7 lists them in references.
- Corrected the first authors of DocEdit-v2 (Suri, M.) and Cornet (Singh, M.).
- Added Barrot et al., Mathur et al., OpenAI, Salemi et al. and Wang et al.
- Changed "Barrot, Llenares, & Del Rosario" and "Miraz, Ali, & Excell" to "et al." throughout (Chairman #1).

**Appendices**
- Removed the 19 professor unit test cases and 3 integration cases, with their screenshots. This includes UT-ADM-03 and the old IT-12, which changed a user's role to Professor.
- Renumbered UT-ADM-04 to 08 as 03 to 07, and the integration cases as IT-01 to IT-13.

**Numbering**
- Figures renumbered 1–352 and tables 1–39, with every in-text reference updated.
- The Table of Contents, List of Tables and List of Figures have page numbers taken from the v3 PDF. "Machine Learning Models" and "Performance of the Prediction Models" were added to the contents.

## 3. Figures

**Redrawn from the code**, black and white, Times New Roman, print resolution:
- **Figure 1, Conceptual Framework:** no "User Outcomes" box and no keystroke logging.
- **Figure 11, Program workflow (User):** Register → Confirm email → Log in → device code → (two-factor) → Dashboard, with Plans and Billing.
- **Program workflow (Administrator):** student verification only.
- **Functional Decomposition:** User and Administrator only; adds Version History, Subscription and Usage, and the codes under Authentication.
- **Gantt chart:** redrawn sharp (it was a blurred 912 × 807 picture) from the team's v7 workbook, May 4 – December 4, 2026.
- **Use case diagram:** User and Administrator, listing exactly the 14 use cases described in the chapter.
- **System Use Case Models:**
  - all redrawn
  - Authenticate Account adds the confirmation code and device code
  - the 4 new ones are drawn: Manage Subscription, View Version History, Share Document, Check Originality
- **Supabase and Redis database designs, and the ERD:** professor tables removed; trusted_devices, the plan columns and the version authors added; the new Redis keys.
- **Network design, model and topology:** the clients are the User and the Administrator; there is no Professor node.
- **Business Model Canvas:** redrawn sharp with the same content. Customer Segments now reads "Researchers" instead of "Professors, Researchers & Faculty". The revenue streams are unchanged.
- **Roadmap:** the mission box now reads "students, researchers, and content creators" instead of "students, professors, and content creators". Nothing else changed.

**New screenshots** from the running app (e2e student test account):
- Storyboard: Login, Register, Dashboard, My Documents, Trash.
- User guide: create account, log in, dashboard, profile menu, Security (with remembered devices), Academic Verification (students only), Plan & billing, Plans and Pricing, Checkout, Plan Activated, Switch to Free, History, and the My documents / Recent / Shared with me / Pinned / Trash views.
- Two new figures: Sign-in Verification Code and Snapshot Viewer.
- Annotated user-guide screens, retaken with red labels like the originals: Settings, Editor and AI, Data & Account, New Document Menu, New Document Options, My documents (without docs), and the Trash document menu. The old ones showed "class codes" in the search bar, "Join a class" in the New menu, and "Shown to your professors".
- The user-guide tables and steps match:
  - "Plans and Pricing", students-only verification, remembered devices, no "Join a class"
  - the button is now "New content", with 4 menu options
  - the Settings rows match the screenshot
- Remaining professor and class wording removed: notifications, the Redis attempts key, search bar, profile import, preset import, and share expiry.
- The "Network Model" sub-heading had been merged into the network design caption; it is now on its own line.

## 4. Still for you
- **Gantt chart, for your information:** it schedules "Conducting Data Gathering" for July 1 – August 7, 2026, while the responses are dated September 20 – November 11, 2026. It's left as planned in the workbook.
- **Appendix C, Survey Questionnaire:** already the final instrument.
- **Appendices D and E, retested December 9:** UT-ACC-01 and IT-01 now include the confirmation code (sign up → "Confirm your email" → code → Login, and for IT-01 sign in → dashboard → new document). Both passed against the local stack, with the code read from the server log because email sending is not set up yet. Tables 31 and 32, the two appendix pages (Date Tested 12/09/2026) and their four figures are replaced. The code-and-terminal figures are rendered from the real test code and the real pytest output (`tools/render_test_figure.py`), not IDE screenshots. New test cases for the other new features only if your adviser wants them.
- **User guide remade (December 9):** every step is now a short lead sentence, a screenshot with red boxes and numbered arrows, its caption, and a numbered list explaining each arrow, like the GovSolve and WisEnergy guides. The Functionality/Feature tables are gone. 28 figures (Figures 48–75), one per page, covering sign-up with the email code, sign-in with the device code, the dashboard, every Settings section, plans and checkout, creating documents, the editor (Home, Insert and Styles tabs, Share, Assistant, Suggestions, Tools, History) and the document and Trash menus. The screenshots come from the running app (`figures/chapter_3/capture_user_guide.py`).
- **Chapter IV charts fixed:** in the earlier v3 PDF every survey chart sat one figure too early (the last user guide figure showed the sex chart). The charts are now placed by caption title, so they stay right when figure numbers change.
- **App text fixed:** three professor leftovers in the app (frontend, not committed yet):
  - the mobile "+ New" menu showed "Join a class"
  - Settings › Profile said "Shown to your professors"
  - Editor & AI said "shared by a professor or teammate"
- **Fixed after the IEEE test:** a sentence in Chapter IV inside a Word content control still said "In Table 40" (the table is now Table 36). It reads "In Table 36" now.
- **Last check in Word:** open the docx, check page breaks around the new figures, and update fields if Word asks.
