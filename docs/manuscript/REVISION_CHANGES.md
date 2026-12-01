# Manuscript revisions: what changed in v3

**Files**
- `IntelliDocs_Manuscript_Final_v3.docx`: the edited manuscript. `IntelliDocs_Manuscript_Final_v2.docx` is untouched.
- `IntelliDocs_Manuscript_Final_v3.pdf`: exported from the v3 docx with Word, 346 pages.
- Checklist this was done from: `REVISION_CHECKLIST.md`.
- Figure sources: `figures/chapter_3/*.py`, rendered at print resolution; screenshots are in `figures/chapter_3/screens/v3/`.

Text you must fill in is **highlighted yellow** in the docx and starts with `[CONFIRM: …]`. Search the docx for "CONFIRM" to find every one.

## 1. Fill in (highlighted in the docx)

| Where | What to fill |
|---|---|
| Ch III, Research Respondents | Sampling method; survey platform; start and end dates |
| Ch III, Data Cleaning | How many incomplete or duplicate responses were removed |
| Ch III, Machine Learning Models; Ch IV, Performance of the Prediction Models | DistilBERT validation accuracy. It isn't saved anywhere in the repo; the training run prints it (`ml/training/train_distilbert.py`) |
| Ch III, List of Modules | The developer responsible for each of the 4 new modules |
| References | Full entries for KnowledgeHut (2021), Miraz et al. (2022), Sevilla & Zulueta (2021) and Zon & Boisvert (2021) |
| References, Zon & Boisvert (2021) | The "23.8 million hours, US$1.1 billion" figure matches Jiang et al. (2019) in PLOS ONE. Check which source you used |
| References | DocEdit pages and DOI; the remaining EasyEdit authors; Marfurt's initial; the Lawve.ai URL |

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
- Added a findings and conclusion paragraph: N = 406, grand means 4.17 / 3.57 / 3.89 / 3.90, and the top features.
- Stated the respondents as 405 students and 1 faculty member.
- Described the prediction engine as it is built.

**Chapter II**
- Removed the "User Outcomes & Productivity Benefits" RRL (your addition), and the matrix row of the same name (Chairman #4).
- Fixed the matrix's swapped author labels: DocEdit = Mathur, DocEdit-v2 = Suri, CoEdIT = Raheja.
- "User Transparency" now describes what the app shows (Panel 2).
- "Reinforcement-based" is now supervised retraining.
- Removed "keystroke logging" from the conceptual framework text.

**Chapter III**
- **Research Respondents:** added N and survey details. A new Data Cleaning paragraph covers reverse scoring, the 32 straight-liners, the program standardization, and the 378/284 open-ended answers (Panel 1).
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
- **Respondents:** stated as 405 students and 1 faculty member. "Figure 390" is fixed.
- **Related literature** (Panel 1): 1–2 sentences of support after Tables 39–43, citing Chapter II.
- **New "Performance of the Prediction Models" section** answering objective 2. It refers to the Chapter III section rather than a table.
- **Software Testing Results:** 112 unit and 13 integration cases, all passed, instead of "pending". UAT is left as it was.
- **Conclusion:** written per objective.
- **Recommendations:** citations, the originality check and version history are no longer listed as future work, because they exist.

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
- **Gantt chart:** redrawn sharp (it was a blurred 912 × 807 picture). Same tasks and dates, with two typos fixed.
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
- **Business Model Canvas revenue streams, roadmap and budget revenue:** waiting for your adviser's sample. Only the professor wording was changed in these figures.
- **Appendix C, Survey Questionnaire:** replace it with the final instrument if it isn't already.
- **Appendices D and E:** some recorded tests describe the old flows. Retest them before the final copy:
  - UT-ACC-01 and IT-01: registration now asks for a confirmation code instead of opening the dashboard.
  - New test cases for the new features, if your adviser wants them.
- **Screenshots I didn't retake:** the "Confirm your email" screen. Taking it means registering a new account in your database, so I didn't.
- **App text fixed:** three professor leftovers in the app (frontend, not committed yet):
  - the mobile "+ New" menu showed "Join a class"
  - Settings › Profile said "Shown to your professors"
  - Editor & AI said "shared by a professor or teammate"
- **Fixed after the IEEE test:** a sentence in Chapter IV inside a Word content control still said "In Table 40" (the table is now Table 36). It reads "In Table 36" now.
- **Last check in Word:** open the docx, check page breaks around the new figures, and update fields if Word asks.
