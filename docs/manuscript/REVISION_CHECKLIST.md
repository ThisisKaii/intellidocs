# IntelliDocs Manuscript — Revision Checklist (post oral defense)

This is a **list only**. Nothing in the manuscript has been changed yet. Tick each item once you agree with it, or strike it out, before any edits start.

**Verdict:** Accepted with Major Revision.

**Sources of each item:**
- **Chairman #1–7**
- **Panel 1**: manuscript and system
- **Panel 2**: CodeAura notes
- **Handwritten notes**
- **Team**: your own additions (remove the "User Outcomes" RRL; the system flow should be Register → Confirm → Login)

**Final version:** `docs/manuscript/IntelliDocs_Manuscript_Final_v2 (1).pdf` (369 pages).
- It was exported from `IntelliDocs_Manuscript_Final_v2.docx` (saved at 11:47, PDF at 11:48 on 25 Nov). All edits go into that docx, then a new PDF is exported from it. The problem passages listed below were checked and are all present in the PDF.
- Locations use headings, figure and table numbers. "p." means the page in the PDF viewer (the file's page count), not the number printed on the page.

| Section | PDF page |
|---|---|
| Abstract | 3 |
| Objectives of the Study | 33 |
| Scope and Limitations (the "single-user" line) | 34 |
| Significance of the Study | 35 |
| Definition of Terms | 37 |
| RRL: User Transparency & Suggestion Presentation | 42 |
| RRL: User Outcomes & Productivity Benefits (to remove) | 43 |
| Comparative Matrix (Table 1) | 48 |
| Research Respondents | 54 |
| Data Gathering | 55 |
| Program Workflow text / Figures 11–13 | 62 / 63–64 |
| Business Model Canvas (Figure 10) | 62 |
| Business Roadmap (Figure 15) | 67 |
| Functional Decomposition (Figure 16) | 69 |
| Gantt Chart (Figure 17), AI System Architecture (Figure 18) | 70 |
| Use Case Diagram (Figure 19) | 73 |
| Use cases: Authenticate Account / Track Behavior / Use AI Assistant / Review Document / Manage Users | 74 / 81 / 83 / 84 / 85 |
| Storyboard: Login / Register / Document Editor | 91 / 92 / 97 |
| Database Design (Figures 38–40) / ERD (Figure 41) | 100 / 102 |
| Data Dictionary (starts) / CLASS_ENROLLMENTS / Redis keys | 103 / 109 / 113 |
| Network Design ("Pal-AI") | 115 |
| Technology Stack (Figure 45) / Budget | 118 / 119 |
| Functional Requirements / List of Modules (Table 34) | 121 / 122 |
| Testing Phase / User Guide | 125 / 143 |
| Chapter IV / "Figure 390" typo / Table 39 / Table 42 | 176 / 182 / 184 / 191 |
| C. Software Testing Results / Conclusion / Recommendations / Translational | 195 / 196 / 198 / 199 |
| References | 200 |
| Appendix C Survey / D Unit Testing / E Integration Testing | 212 / 223 / 354 |

**Left as-is by decision:**
- Technology Stack (Figure 45 and its text)
- User Acceptance Testing (UAT)

---

## 0. Revised objectives: the yardstick for every chapter

**Chairman #2:** objective 2.4 isn't attainable as written. The system doesn't do reinforcement learning. It stores accepted and rejected suggestions as labeled examples and retrains supervised models.

- [ ] **General Objective** (Chapter I, "Objectives of the Study")
  - Change "…with continuous refinement driven by user feedback…" so it matches 2.4 below.
  - Proposed: *"To design, develop, and implement a web-based intelligent document editing system that learns users' formatting behaviors through machine learning, automates repetitive formatting through confidence-scored suggestions and a natural language command interface, and refines its predictions from users' accepted and rejected suggestions, at the University of Cebu Lapu-Lapu and Mandaue."*
- [ ] **Specific Objective 2.4** (the 4th bullet under objective 2)
  - Current: "continuous improvement through reinforcement learning from accepted suggestions and retraining from rejected ones."
  - Proposed: *"continuous improvement by recording accepted and rejected suggestions as labeled feedback and periodically retraining a per-user prediction model."*
  - System fact: feedback is logged as labeled data and the per-user Random Forest is retrained on it, blended with weight `min(0.6, n/(n+20))` (`ml/src/main.py`).
- [ ] **Specific Objective 2.1** "behavioral tracking of user formatting actions as sequential patterns" can stay, as long as the scope limitation below is added.
- [ ] Objectives 1, 3 and 4 stay as they are. Every chapter must answer them, as in the table below.

### Objective → chapter traceability (add this table under the objectives, or keep it as your own guide)

| Objective | Answered in | What must be there |
|---|---|---|
| 1. Analyze existing editors: processes and challenges | Ch II (Related Studies, Comparative Matrix); Ch IV Tables 39–40 | Findings tied back to RRL (see Ch IV items) |
| 2.1 Behavioral tracking as sequential patterns | Ch III AI System Architecture, new ML Model subsection, Track Behavior use case; Ch IV Table 41 | LSTM on the last 5 actions per document type; the limitation in the scope |
| 2.2 ML prediction with confidence scoring | Ch III ML Model subsection; Ch IV Table 41 and the ML results paragraph | The Rules → RF → DistilBERT → per-user RF / LSTM steps, confidence %, measured accuracy |
| 2.3 Natural language bulk formatting | Ch III Use AI Assistant use case, Storyboard (Editor); Ch IV Table 41 (MTPS10–11) | The assistant's real tools |
| 2.4 Continuous improvement (revised) | Ch III Architecture (Fine-tuner), ML Model subsection; Ch IV ML results | Labeled accept/reject feedback, then per-user retraining |
| 3. Most effective features | Ch III Functional Requirements, List of Modules; Ch IV Table 42 | Only features the system has |
| 4. Acceptability and effectiveness | Ch IV A–C, Conclusion | Per-objective conclusion (UAT left as-is) |

---

## Front matter

- [ ] **Abstract** (Panel 1: "does not present the actual findings")
  - Add one paragraph of findings:
    - N = 406 respondents
    - Current formatting practices: grand mean 4.17
    - Problems encountered: 3.57 (reverse-adjusted)
    - Mechanisms: 3.89
    - Key features: 3.90
    - The top-rated features (confidence-scored suggestions with preview, M = 4.25; automatic formatting checker; before/after preview)
  - Add one conclusion sentence.
  - Trim the methodology and feature description, which is too long now.
- [ ] **Abstract, paragraph 3:** "hybrid prediction engine … including Long Short-Term Memory networks and supervised model updating."
  - Describe the real steps briefly: rule-based checks, a Random Forest classifier, a DistilBERT model when the Random Forest is unsure, per-user models (Random Forest plus LSTM) that learn the user's habits, all with confidence scores.
  - System fact: `ml/src/main.py`; models in `ml/models/` (`base_model.pkl`, `distilbert_int8.onnx`, `lstm/`).
- [ ] **Abstract, paragraph 2:** "undergraduate student researchers and academic faculty". Only 1 of 406 respondents was faculty (Ch IV, Figure 90). Say "undergraduate students (and one faculty member)" or just "undergraduate students".
- [ ] **Abstract, keywords:** add "Random Forest" and "Subscription-based web application" only if Chapter III ends up describing them. Optional.
- [ ] **List of Tables and List of Figures:** renumber after the removals below (Figure 12, Figure 27, the professor data dictionary tables, and so on).

---

## Chapter I: Introduction

- [ ] **Objectives of the Study:** revise as in §0.
- [ ] **Scope and Limitations, paragraph 1** (Chairman #3: put a limitation on "analyzes formatting behaviors as distinct sequential actions")
  - Add to the limitations paragraph: *"Sequential behavior modeling considers only a user's last five formatting actions within the same document type (genre), and learns formatting patterns, not the meaning of the text."*
  - System fact: LSTM over the last 5 actions per genre (`ml/src/main.py`).
- [ ] **Scope and Limitations, paragraph 3:** "the platform operates exclusively as a single-user web application" is **wrong**.
  - The system has sharing, edit and view links, share codes, and real-time co-editing (`server/src/collaboration/yjsServer.ts`).
  - Replace with: "IntelliDocs requires an internet connection; offline editing is not supported."
- [ ] **Scope and Limitations:** add what the system now has, so Chapter I matches Chapters III and IV:
  - Account sign-up confirmed by an emailed code. Google sign-up skips it.
  - Sign-in verification by an emailed code on devices it doesn't recognise, with remembered devices for 30 days.
  - Free, Basic (₱99) and Pro (₱249) plans. Paid plans last 30 days; usage limits reset weekly. Basic leaves the professor accounts out: the system has User/Student and Administrator only.
  - Version history. On shared documents it shows who edited. Old versions open in a viewer for copying.
  - Online originality check and citation search. These already exist, so they can't stay listed as "future" in the Recommendations.
  - System facts: `server/src/utils/plan.ts`, `server/src/controllers/loginCodeController.ts`, `frontend/src/components/editor/HistoryPanel.tsx`, `VersionSnapshotViewer.tsx`, `pages/Originality.tsx`.
- [ ] **Scope:** "It begins by allowing users to securely register and authenticate accounts…" should say "register, confirm their email, and sign in".
- [ ] **Significance of the Study:** remove the professor-specific wording.
- [ ] **Significance, Future Researchers:** "retrieval-augmented chatbot assistance". The assistant finds the relevant document sections by keyword before answering (`server/src/skills/retrieveDocumentSections.ts`), with no embeddings. Either reword as "section-aware AI assistant" or keep "retrieval-augmented" and describe it that way in Chapter III.
- [ ] **Rationale:** in-text citation "(Barrot, Llenares, & Del Rosario, 2021)" appears 3 times. Make it **(Barrot et al., 2021)**. See the Chairman #1 sweep under References.
- [ ] **Definition of Terms** (Table 2 in the docx tables):
  - [ ] **Embedding:** remove, since the system uses no embeddings (see above), or redefine if you keep RAG.
  - [ ] **Google Drive:** "storing, synchronizing, and managing" becomes: import from Drive on every plan; "Save to Google Drive" and keep-in-sync on Basic and Pro.
  - [ ] **Hybrid Machine Learning** and **Neural Network:** match the real steps (rules, Random Forest, DistilBERT, LSTM).
  - [ ] **Isolation Manager:** keep only if the user-facing "isolate this document" control is described in Chapter III. It exists as `is_isolated` on documents (`frontend/src/pages/Document.tsx`).
  - [ ] **Add:** Random Forest, DistilBERT, Logistic Regression (grammar quality), Subscription Plan (Free/Basic/Pro), Email Verification Code, Remembered Device, Version Snapshot.

---

## Chapter II: Review of Related Literature and Studies

- [ ] **Remove the RRL section "User Outcomes & Productivity Benefits"** (Team: biased). It is the last thematic subsection before the Conceptual Framework. Also delete the sentence in the chapter intro that lists it.
- [ ] **Comparative Matrix (Table 1):** remove the last row, "User Outcomes & Productivity Benefits" (Chairman #4: biased to the system owner).
- [ ] **Comparative Matrix, column headers:** the authors are swapped. Correct them to:
  - DocEdit = **Mathur et al. (2023)**
  - DocEdit-v2 = **Suri et al. (2024)**
  - CoEdIT = **Raheja et al. (2023)**
- [ ] **Comparative Matrix:** make sure every cell has its ✓ or ✗ visible in print. The text extract shows them empty; they may be images that didn't survive.
- [ ] **Comparative Matrix, paragraph after the table:** remove the sentence about productivity outcomes so it matches the removed row.
- [ ] **"User Transparency & Suggestion Presentation"** (Panel 2): add one or two sentences describing what IntelliDocs actually shows, so the RRL connects to the system:
  - a confidence percentage
  - a short reason
  - a before/after preview
  - Accept / Dismiss per suggestion
  - "Accept all" for a group
  - System fact: `frontend/src/components/editor/EditorSidePanel.tsx`, `FormatPrompt.tsx`.
- [ ] **"Continuous Improvement & System Learning":** "IntelliDocs' reinforcement-based learning mechanism" becomes "feedback-based retraining (supervised)", to match the revised 2.4.
- [ ] **Conceptual Framework (Figure 1 and paragraphs):** "keystroke logging" isn't done. The system logs formatting actions, not keystrokes. Remove it from the figure and the text. Make every box match a real module.
- [ ] **Related Studies, CoEdIT contrast:** "using an LSTM and behavioral tracking" is fine. Optionally add "and a per-user Random Forest".
- [ ] **Remove or replace citations that can't be verified or are incomplete.** Each needs a full APA 7 entry with authors, title, venue and DOI/URL, or it gets dropped from both the text and the References:
  - Heo, M. & ? (2023), *Feedback loops and reinforcement learning in intelligent writing assistants*
  - Park, J. & ? (2024), *Continuous system learning from user interaction in document editors*
  - Singh, P. & ? (2023), *Reinforcement learning and user feedback in adaptive document editing systems*
  - Zamani, H. & ? (2022), *Natural language command interfaces for document editing* (the DOI points to a different paper; check it)
  - Lawve.ai (2026)
  - Akiki (n.d.), Findlater (n.d.), Li (n.d.), Mensh (n.d.): add years. These are real papers with DOIs, so the years can be found.

---

## Chapter III: Research Methodology

### Research design and data
- [ ] **Research Respondents** (Panel 1: "not updated, lacking details"). Add:
  - Total N = 406: 405 undergraduate students and 1 faculty member.
  - The sampling method you used (for example, convenience or purposive).
  - When the survey ran, and how it was administered (online form).
  - The breakdown table or a reference to Ch IV Figures 88–91.
- [ ] **Data cleaning** (Panel 1). Add a short paragraph covering:
  - incomplete or duplicate responses removed (state how many)
  - reverse-scored items (Ch IV uses "reverse-adjusted" means, so explain this here)
  - free-text program names standardized into colleges (Ch IV Figure 91)
  - 378 open-ended entries, of which 284 were substantive
- [ ] **Research Instrument, Procedure, Ethical Considerations, Testing Phase, Evaluation Phase:** future tense ("will obtain", "will be put to the test") becomes past tense. The study is done.
- [ ] **Data Gathering, ML datasets:** "WikiText-103 and JFLEG … to train the natural language and grammar correction models".
  - Confirm and list the real training data: the formatting dataset built from academic papers (`ml/dataset/extract_academic_papers.py`, `ml/dataset/preprocess.py`) and the grammar data (`ml/grammar/grammar_checker.py`; JFLEG/WikiText are referenced in `ml/dataset/download.py`).
  - Name what each dataset trains.

### NEW: Machine Learning Model subsection (Panel 1: "Discussion about the ML model, update Chapter 3 & 4")
- [ ] Add a subsection after "AI System Architecture" describing the real models:
  - **Formatting prediction, in order:**
    1. Rule-based checks: presets and the user's own bindings.
    2. A **Random Forest** (200 trees) trained on the formatting dataset (`ml/models/base_model.pkl`).
    3. A **DistilBERT** classifier (ONNX, int8) when the Random Forest's confidence is low (`ml/models/distilbert_int8.onnx`).
    4. A **per-user Random Forest** blended in with weight `min(0.6, n/(n+20))`, so it grows with the user's own data.
    5. An **LSTM** (embedding 16 → LSTM 32) that reads the user's last 5 actions in the same document type and predicts the next. In hybrid mode, confidence = 0.7·RF + 0.3·LSTM.
  - **Inputs (features):** position in the document, text length, punctuation, capitalization, neighbouring blocks, document type.
  - **Feedback loop:** accepted means a positive label, rejected means a negative label. These are stored (`prediction_feedback`, DuckDB features) and used to retrain the per-user model.
  - **Grammar and spelling:** a TF-IDF + **Logistic Regression** grammar-quality classifier (`ml/models/grammar_model.pkl`), NLTK part-of-speech rules, pyspellchecker with edit distance, and Harper (in the browser).
  - **Measured accuracy:** report the evaluation numbers you have. For example, the compliance checkpoint style accuracy is 0.969 and flow accuracy 0.869 (`ml/models/checkpoints/compliance.json`). Add the Random Forest and DistilBERT validation accuracy from the training run.
  - Add one figure (the step-by-step flow) and one table (model, purpose, input, output, accuracy).

### Planning
- [ ] **Program Workflow (text, Figures 11–13)** (Handwritten note, Panel 2 "does not follow the flow chart", Team)
  - Text: "The system begins when the user logs into their account or registers…" becomes:
    - **Email sign-up:** Register → Confirm email (6-digit code) → Login → enter credentials → verification code (only on a device not recognised) → Dashboard.
    - **Google sign-in:** Google → verification code if the device is new → Dashboard.
  - Redraw Figure 11 to match. Rename it "Program workflow of IntelliDocs (User)".
  - System facts: `frontend/src/pages/Register.tsx`, `Login.tsx`, `AuthCallback.tsx`, `components/LoginCodeChallenge.tsx`. The confirm-email step is being added to the system now.
  - [ ] **Delete Figure 12**, "Program workflow of IntelliDocs (Professor)".
  - [ ] Check Figure 13 (Administrator) against what the admin can actually do: view users, change a user's role, verify student applications, reports, view all documents read only, export empirical data (`server/src/routes/adminRoutes.ts`).
- [ ] **Business Model Canvas, Validation Board, Roadmap:** remove professor/class customer segments and activities. The revenue part is under **Revenue streams: approved, waiting for the adviser's sample** below.
- [ ] **Business Roadmap 2027:** "collaboration" is listed as future work, but it already exists. Remove it from the future list.
- [ ] **Functional Decomposition Diagram (Figure 16):** add Subscription & Usage, Account Verification, and Version History & Snapshots, or merge them into existing modules. Make sure there's no professor module.
- [ ] **Gantt Chart (Figure 17)** (Panel 1: "blurred"): re-export at 300 DPI or as a vector.

### Analysis and design
- [ ] **AI System Architecture (Figure 18):** the "Fine-tuner" paragraph says it retrains "the RandomForest classifier". That's correct. Make it consistent with the new ML Model subsection.
- [ ] **Use Case Diagram (Figure 19)** (Panel 2: "proper format, alignments, specially in use case diagram"; Panel 1: "business use case and system use cases did not match")
  - Actors: **User** (and Student) and **Administrator** only.
  - Text: "the two primary users, the Student and the Professor" becomes "the User and the Administrator".
  - Redraw with aligned boxes, a consistent «include»/«extend» notation, and one actor per side.
  - Make the business use cases and the system use cases list the **same** use cases with the same names.
- [ ] **Delete Figure 27 and the "Review Document" use case** (professor).
- [ ] **Authenticate Account (Figure 20):** add the email confirmation code at sign-up, the sign-in code on a new device, and remembered devices. Precondition "valid institutional email" becomes "a valid email" (any email works).
- [ ] **Use AI Assistant (Figure 26):** "summarizing a document is extended by translating the summary into another language" isn't done. Remove it. List the real tools:
  - formatting changes with a preview
  - fixes for the scanner's suggestions
  - citations and references
  - writing tasks (organize notes, refine tone)
  - page setup
  - captions
  - a summary of the user's formatting behavior
  - System fact: `server/src/mcp/toolRegistry.ts`, `server/src/controllers/aiController.ts`.
- [ ] **Track Behavior (Figure 25):** "flagging anomalous usage" and "behavior report" aren't done as described. Replace with: formatting actions are logged per document type, learned habits are offered as suggestions, and the user can isolate a document from learning.
- [ ] **Manage Users (Figure 28):** "add a new user… sending an invitation email… deactivate a user's account" aren't in the system. Replace with: view all users, change a user's role, approve or reject student verification (`server/src/routes/adminRoutes.ts`).
- [ ] **Manage Reports (Figure 29):** check against the admin reports page (reports, time series, export). Keep it only if the date-range filter exists.
- [ ] **Manage Documents (Figure 21):** "Uploading a document always includes an automatic formatting prediction pass" is approximately true, since the scanner runs when a document opens. Keep it.
- [ ] **Add system use cases** for features that exist but aren't documented:
  - **Manage Subscription:** view plans, buy or renew Basic/Pro, switch to Free, view weekly usage.
  - **View Version History:** view, compare, restore, name a snapshot, copy from an old version, see who edited on shared documents.
  - **Share Document:** invite by email, link, code, permissions, expiry.
  - **Check Originality:** self-check and online check.
- [ ] **Story Board:**
  - [ ] **Screen 2, Login:** after valid credentials, a device that isn't recognised gets "Check your email" with a 6-digit code, then the Dashboard. Error text: use what the app really shows.
  - [ ] **Screen 3, Register:** "creates the account and redirects the user to the Dashboard" becomes "sends a 6-digit confirmation code; after confirming, the user goes to Login". Button label: check that "Create Research Account" matches the app.
  - [ ] **Screen 5, My Documents:** "confidence scores" per document. Check that the list really shows them; remove if not.
  - [ ] **Screen 7, Document Editor:**
    - "custom contentEditable document editor" becomes "a custom rich-text editor built on TipTap/ProseMirror".
    - "accepts the suggestion by pressing Tab or rejects it by pressing Escape" becomes Ctrl/Cmd+Enter or the Accept button to accept, Escape or Dismiss to reject.
    - "auto-saves … via Supabase Realtime" becomes "auto-saves through the API; shared documents sync live between editors".
    - "Gemini AI assistant" becomes "AI assistant". The tech stack figure stays as is.
  - [ ] Screen numbers go 1, 2, 3, 4, 5, **7**, 8. Renumber, or add the missing Screen 6.
  - [ ] **Add screens:** Confirm Email, Sign-in Code, Plans & Pricing, Settings → Plan & billing, History (with authors and snapshot viewer), Originality.
- [ ] **Database Design (Figures 38–40), ERD (Figure 41), Data Dictionary**
  - [ ] **Remove** the professor and class tables: CLASS_ENROLLMENTS, DOCUMENT_COMMENTS, DOCUMENT_REVIEWS, PLAGIARISM_SCANS, PLAGIARISM_MATCHES. Remove them from the ERD too. The tables still exist in the database but are unused while the professor workflow is hidden.
  - [ ] **FOLDERS:** remove the class columns (folder_type 'class', class_code, academic_term, join_code, source_class_name, rubric) from the dictionary.
  - [ ] **ROLES and USER_PROFILES:** roles are user, student and admin. Remove professor, faculty_id, and requested_role 'professor'.
  - [ ] **Add TRUSTED_DEVICES** (id, user_id, token_hash, label, created_at, last_used_at, expires_at). Migration `db/supabase/055_trusted_devices.sql`.
  - [ ] **USER_PROFILES.plan:** values are now free, basic and pro; plan_renews_at is the date the paid plan ends. Migration `056_plan_tiers.sql`.
  - [ ] **DOCUMENT_VERSIONS:** add edited_by and contributors. Migration `057_version_authors.sql`.
  - [ ] **Redis keys** (Data Dictionary of Redis Keys): add
    - `login:code:*` and `signup:code:*` (hashed codes, 10 min)
    - `login:verified:*` (verified sign-ins)
    - `usage:<kind>:<user>:<week>` (weekly plan counters)
    - `drive:saved:*` (the Drive file a document was saved to)
  - [ ] **Explain in plain words what each database does** (Panel 2: "What does it do in your system: Supabase, Redis, DuckDB"). One short paragraph each:
    - **Supabase (PostgreSQL + Auth + Storage):** accounts, documents, versions, shares, presets, plans, pictures.
    - **Redis:** short-lived, fast data such as sign-in codes, rate limits, weekly usage counts, caches and the behavior buffer.
    - **DuckDB:** analytics on behavior data, turning raw formatting actions into the training features for each user's model.
- [ ] **Network Design:**
  - The sentence "Present the network and deployment design showing how…" is a leftover instruction. Delete it.
  - "the idealized network architecture for **Pal-AI**" is a copy-paste error. Change to IntelliDocs.
  - "Network Toplogy" is misspelled in the Figure 44 caption.

### Build phase
- [ ] **Technology Stack:** no change (your decision).
- [ ] **Software Specification (Table 33):** check the versions against `frontend/package.json` and `server/package.json`. Optional.
- [ ] **Functional Requirements:**
  - [ ] **Authenticate Account:** "allow students and professors to register…" becomes "allow users to register, confirm their email with a code, sign in (email/password or Google), verify a new device with an emailed code, and log out".
  - [ ] **Edit Document Content:** "track changes" and "find-and-replace" were both not found as editor features. Remove them, or show where they are in the app.
  - [ ] **Add:** Manage Subscription (plans, weekly limits), Manage Version History (snapshots, copy from old versions, authors on shared documents), Check Originality, Share Document, Save to Google Drive (Basic/Pro).
- [ ] **Non-functional, Usability:** "enables students and professors" becomes "enables users".
- [ ] **Non-functional, Security:** add email verification at sign-up and on new devices, and optional authenticator-app 2FA.
- [ ] **List of Modules (Table 34):** delete the **Professor** column and the professor-only rows (classes, submissions, grading, class plagiarism scans, feedback). Add rows for the new modules above.
- [ ] **Testing narrative** (Unit, Integration, Alpha, Acceptance paragraphs): past tense, and consistent with Appendices D and E. UAT content itself is left as-is.

### Implementation / deployment user guide
- [ ] **Steps 3–4, Account Registration and Logging Users:** match the new flow, Register → Confirm email → Login → code on a new device. Replace Figures 47–49.
- [ ] **Step 6, Profile icon:** "upgrade for pro" becomes "Plans and pricing / Manage plan".
- [ ] **Step 10, Academic Verification:** remove the Professor option and the "professor" wording. Students only. Replace Figure 55.
- [ ] **Step 11, Plan and billing:** rewrite for Free / Basic / Pro, the Plans page, the 30-day plan with Renew and Switch to Free, and the weekly usage bars. Replace Figures 56–60. "Cancel subscription" no longer exists; it is "Switch to Free".
- [ ] **Step 8, Security:** add "Remembered devices".
- [ ] **Step 16, History:** add Save snapshot, View (the snapshot viewer), Copy or Insert from an old version, and who edited on shared documents.
- [ ] **Add:** Save to Google Drive (export menu), Plans page.
- [ ] Two items are numbered "14". Renumber.
- [ ] **Formatting** (Panel 1: "Refer to the Capstone Manual"): the format fixes are already in the final PDF. Recheck only the pages the revisions add or change. Re-export blurred figures at 300 DPI (Panel 1: "Majority of the figures are not readable").

---

## Chapter IV: Presentation, Analysis and Interpretation of Data

- [ ] **Related literature support** (Panel 1: "Lacking related literature/theory/studies that support the interpretation of data"). Add 1–2 sentences after each table's interpretation, citing Chapter II:
  - [ ] **Table 39** (current practices, 4.17) and **Table 40** (problems, 3.57): formatting time burden (Zon & Boisvert, 2021; Mensh), templates not adapting (Miraz et al., 2022).
  - [ ] **Table 41** (mechanisms, 3.89):
    - confidence scores and trust (Rechkemmer & Yin, 2022)
    - natural-language commands (Mathur et al., 2023; Raheja et al., 2023)
    - personalization (Salemi et al., 2024)
    - learning layout from position features (Huang et al., 2022)
  - [ ] **Table 42** (features, 3.90): previews and accept/reject control (Rechkemmer & Yin, 2022), document-wide checking (Singh et al., 2023).
  - [ ] **Table 43** (recommendation themes): link the "more templates/presets" theme to the preset system in Chapter III.
- [ ] **ML model results** (Panel 1: update Chapter 3 & 4). Add a short section, "Performance of the Prediction Models", answering Objective 2:
  - accuracy of each model
  - the confidence-score range
  - how the per-user model weight grows with data
  - the numbers from the ML evaluation (see the Chapter III ML subsection)
- [ ] **"C. Software Testing Results":** the text says testing is "in progress and pending … no empirical test-case pass" results. That contradicts **Appendix D (Unit Testing)** and **Appendix E (Integration Testing)**, which have results.
  - Summarize the unit and integration results: number of test cases and passes.
  - UAT is left as-is.
- [ ] **Primary Document Editing Platform:** "**Figure 390** illustrates…" should be **Figure 93**.
- [ ] **Profile of Respondents, intro:** "undergraduate students and academic faculty" needs a note that faculty is 1 of 406. Keep the claims about faculty to a minimum.
- [ ] **Chapter IV intro:** "This chapter analyzes and interprets data, detailing … the software engineering methodology, and phases…" is copied from Chapter III. Rewrite it to describe Chapter IV.

---

## Conclusion, Recommendations, Translational Research

- [ ] **Conclusion:** write it **per objective**: 1, 2.1–2.4 (revised), 3, 4. Each gets its finding and a mean. It must not claim anything the system or data don't show.
- [ ] **Conclusion, paragraph 2:** "a continuous supervised feedback retraining loop" is fine (it matches the revised 2.4). "LSTM and RandomForest": add DistilBERT.
- [ ] **Recommendation 1**, "Completion of Empirical Software Testing": unit and integration testing are done, so rewrite as "broader benchmarking of the prediction models across document types" (UAT left as-is).
- [ ] **Recommendation 3**, "Integration of Automated Citation and Bibliography Management": **already in the system** (citation search via Crossref and Semantic Scholar, APA/IEEE formatting: `server/src/models/citationSourceModel.ts`, `frontend/src/lib/citationFormats.ts`). Change to an improvement, such as MLA and Chicago styles or PDF metadata extraction, or remove it.
- [ ] **Recommendation 4**, "… integrated similarity and duplication checking": **originality checking already exists** (`server/src/skills/runWebOriginalityCheck.ts`). Keep only the domain-terminology part.
- [ ] **Recommendation 5:** "granular version history recovery" already exists (History panel, named snapshots, snapshot viewer). Keep offline editing; drop version history.
- [ ] **Translational Research, paragraph 2:** "document isolation privacy controls". Keep only if Chapter III describes document isolation; otherwise remove.

---

## References and Appendices

- [ ] **APA 7 in-text citations** (Chairman #1: "Citation involving three authors is not an APA format; one author followed by et al."). Sweep the **whole manuscript**:
  - every source with **3 or more authors** becomes **First author et al. (year)**, starting from the first citation
  - for example, (Barrot, Llenares, & Del Rosario, 2021) becomes (Barrot et al., 2021)
  - Miraz, Ali, & Excell becomes Miraz et al.
  - check Huang et al., Raheja et al., Suri et al., Mathur et al. and Salemi et al. for consistency
  - Two authors stay "A & B" in parentheses and "A and B" in narrative.
- [ ] **Reference list:** full APA 7 entries, in alphabetical order, with a hanging indent.
  - [ ] Fix the truncated author lists ("Heo, M. &.", "Park, J. &.", "Singh, P. &.", "Zamani, H. &.", "Stede, M. &.", "Li, J. &.", "Findlater, L. &.", "Mensh, B. e.") or remove those sources (see Chapter II).
  - [ ] Replace "(n.d.)" with real years where the DOI gives one.
  - [ ] Fix "AC Computing Surveys" to "ACM Computing Surveys" (Akiki).
  - [ ] Every in-text citation must have a reference entry and vice versa. Missing entries include Zon & Boisvert (2021), Barrot et al. (2021), Miraz et al. (2022), Sevilla & Zulueta (2021), OpenAI (2023), Salemi et al. (2024), Mathur et al. (2023), Wang et al. (2023) and KnowledgeHut (2021). Check each.
- [ ] **Appendix C, Survey Questionnaire** (Panel 1: "Appendices not updated"): replace it with the final instrument actually used (items CFP, PEEP, MTPS, TKFPS and Section E).
- [ ] **Appendix B, Research Environment:** update the photos and description if needed.
- [ ] **Appendix D (Unit) and E (Integration):**
  - Remove professor test cases (classes, grading, class scans, feedback).
  - Add test cases for the new features: confirm email, sign-in code, remembered devices, plans and weekly limits, upgrade prompt, history authors, snapshot viewer, Save to Drive.
  - The server test files in `server/src/**/__tests__/` can be the source.
- [ ] **Curriculum Vitae:** no change needed. Optional.

---

## Revenue streams: approved, waiting for the adviser's sample

The adviser approved adding the revenue streams. These items wait for the sample format the adviser is sending; write them to match that sample.

- [ ] **Business Model Canvas (Figure 10), Revenue Streams and Customer Segments**
  - Add the subscription revenue: Free ₱0, Basic ₱99 / 30 days, Pro ₱249 / 30 days, mock checkout.
  - Drop the professor/class customer segment.
- [ ] **Business Roadmap (Figure 15):** add the subscription launch as a milestone.
- [ ] **Implementation Budget / Cost Specification:** whether to show projected subscription income against the hosting costs.
- [ ] **Chapter I Scope:** whether to describe the plans in the Scope (listed above) or only in Chapter III.

---

## Left as-is by decision
- Technology Stack (Figure 45 and its paragraph).
- User Acceptance Testing (the panel note "Discuss or add the User Acceptance Testing" is not acted on).
