# TAX RECONCILE AI – Intelligent Financial Statement Reconciliation & Statutory Tax Compliance System

**A Phase 3 (100%) Project Report**  
*Submitted in partial fulfilment of the requirements for the award of the degree of*  
**Bachelor of Technology**  
*in*  
**Computer Science and Engineering (Specialization in Artificial Intelligence and Machine Learning)**

**By:**  
- **[Student Name 1]** (Roll No.: `[University Roll No.]`)  
- **[Student Name 2]** (Roll No.: `[University Roll No.]`)  
- **[Student Name 3]** (Roll No.: `[University Roll No.]`)  

**Group No.:** `[Group No.]`  
**Under the Guidance of:** `[Guide Name, Designation]`  

**Department of Computer Engineering & Applications**  
**Institute of Engineering & Technology**  
**GLA University, Mathura – 281406, INDIA**  
**May, 2026**

---

## DECLARATION

We hereby declare that the work which is being presented in the B.Tech. Project **“Tax Reconcile AI – Intelligent Financial Statement Reconciliation & Statutory Tax Compliance System”**, in partial fulfillment of the requirements for the award of the Bachelor of Technology in Computer Science and Engineering Specialization in Artificial Intelligence and Machine Learning and submitted to the Department of Computer Engineering & Applications of GLA University, Mathura, is an authentic record of our own work carried out under the supervision of **[Guide Name]**.

The contents of this project report, in full or in parts, have not been submitted to any other Institute or University for the award of any degree.

**Sign:** \_\_\_\_\_\_\_\_\_\_\_\_\_\_\_  
**Name of Candidate:** `[Student Name 1]`  
**Univ Roll No.:** `[Roll No. 1]`  
**Course:** B.Tech CS (AIML)  

**Sign:** \_\_\_\_\_\_\_\_\_\_\_\_\_\_\_  
**Name of Candidate:** `[Student Name 2]`  
**Univ Roll No.:** `[Roll No. 2]`  
**Course:** B.Tech CS (AIML)  

**Sign:** \_\_\_\_\_\_\_\_\_\_\_\_\_\_\_  
**Name of Candidate:** `[Student Name 3]`  
**Univ Roll No.:** `[Roll No. 3]`  
**Course:** B.Tech CS (AIML)  

---

## CERTIFICATE

This is to certify that the above statements made by the candidates are correct to the best of my/our knowledge and belief.

**Project Mentor**  
`([Guide Name])`  
`[Designation]`  
Dept. of Computer Engg. & App.  
**Date:** \_\_\_\_\_\_\_\_\_\_\_\_\_\_\_  

---

## ACKNOWLEDGEMENT

We would like to express our sincere gratitude to everyone who supported and guided us throughout the successful completion of this project. First and foremost, we extend our heartfelt thanks to our respected project guide, **[Guide Name]**, for their continuous encouragement, valuable feedback, and insightful suggestions at every stage of the project titled **“Tax Reconcile AI – Intelligent Financial Statement Reconciliation & Statutory Tax Compliance System.”** Their technical expertise and guidance have been fundamental in shaping the architecture and outcome of this work.

We are deeply thankful to the Department of Computer Engineering & Applications and GLA University, Mathura, for providing a supportive learning environment, access to essential computing resources, and the necessary facilities that enabled the smooth execution of this project. Working on this system has significantly enhanced our technical knowledge, full-stack engineering skills, teamwork, and analytical problem-solving abilities.

We would also like to thank the Head of the Department for their constant support and motivation, as well as all faculty members, classmates, and friends for their cooperation and encouragement throughout the development lifecycle. Lastly, we owe our deepest appreciation to our families, who have been a continuous source of strength, patience, and motivation.

---

## ABSTRACT

**Tax Reconcile AI** is an automated, full-stack financial statement reconciliation, statistical anomaly screening, and statutory tax compliance auditing system developed to modernize and streamline financial auditing workflows for individuals, accountants, and enterprises. Traditional financial reconciliation is slow, manually intensive, and error-prone, requiring auditors to cross-reference thousands of rows across bank statements, internal accounting ledgers, and government tax filings (such as Form 26AS and AIS) using static spreadsheet lookups. Variations in column naming conventions, clearing date delays, narrative discrepancies, duplicate entries, and undetected statutory violations make manual auditing inefficient and risky.

Tax Reconcile AI addresses these challenges by integrating an automated multi-format ingestion pipeline, a four-tier deterministic reconciliation engine, a non-parametric statistical anomaly detector, a duplicate transaction clustering module, and an Indian Income Tax statutory rule validation engine into one unified web platform. The ingestion pipeline parses heterogeneous financial statements (CSV, XLSX, JSON, and PDF), dynamically resolves column aliases (e.g., mapping `"Posting Date"`, `"Txn Date"`, and `"Narration"` to a canonical schema), sanitizes currency notations, and persists normalized transactions into MongoDB.

At the core of the platform lies its multi-pass reconciliation engine, which pairs bank and ledger entries across exact matches, date-and-amount matches, configurable date-tolerance windows, and amount-mismatch diagnostics, while isolating unmatched `BANK_ONLY` and `LEDGER_ONLY` breaks. Complementing reconciliation, the anomaly detection module applies Interquartile Range (IQR) outlier analysis, repeated round-sum structuring detection, and high-frequency burst analysis, while the statutory tax rule engine validates records against Indian Income Tax Act (1961) provisions—including Section 80C, Section 80D, Section 80CCD(1B), Section 269ST cash receipt ceilings, Section 40A(3) cash expenditure limits, and TDS cross-source tolerances.

The system delivers a responsive, role-based Single Page Application (SPA) built with React 19, TypeScript, and Vite, paired with an asynchronous Python FastAPI backend, JWT/Argon2id authentication, immutable audit logging, and automated PDF/XLSX report generation. Overall, Tax Reconcile AI demonstrates how explainable deterministic algorithms and statistical analytics can drastically reduce reconciliation turnaround time, eliminate human calculation errors, and ensure verifiable statutory tax compliance.

---

## TABLE OF CONTENTS

- Declaration .................................................................................. ii
- Certificate .................................................................................. iii
- Acknowledgement ....................................................................... iv
- Abstract ....................................................................................... v
- Table of Contents ........................................................................ vi
- List of Tables .............................................................................. vii
- List of Figures ............................................................................ viii
- **CHAPTER 1: INTRODUCTION** .................................................... 1
  - 1.1 Overview and Motivation .................................................... 1
  - 1.2 Objectives ........................................................................... 2
  - 1.3 Summary of Similar Applications ........................................ 3
  - 1.4 Organization of the Project Report ..................................... 4
- **CHAPTER 2: SOFTWARE REQUIREMENT ANALYSIS** ...................... 5
  - 2.1 Introduction to Requirement Analysis .................................. 5
  - 2.2 Feasibility Study ................................................................. 5
  - 2.3 Functional Requirements ..................................................... 6
  - 2.4 Non-Functional Requirements ............................................. 7
  - 2.5 Use Case Descriptions ........................................................ 8
  - 2.6 Module Descriptions ........................................................... 9
- **CHAPTER 3: SOFTWARE DESIGN** ............................................... 11
  - 3.1 System Architecture Overview .......................................... 11
  - 3.2 Data Flow Diagrams .......................................................... 12
  - 3.3 UML Diagrams ................................................................. 14
  - 3.4 Database Design ............................................................... 16
- **CHAPTER 4: IMPLEMENTATION AND USER INTERFACE** ................ 19
  - 4.1 Technology Stack Used ..................................................... 19
  - 4.2 Algorithmic & Analytical Architecture ............................... 20
  - 4.3 Frontend Implementation .................................................. 24
- **CHAPTER 5: SOFTWARE TESTING** ............................................. 28
  - 5.1 Algorithmic & API Testing ................................................ 28
  - 5.2 Testing Approaches .......................................................... 29
  - 5.3 Test Case Specifications ................................................... 30
  - 5.4 Concurrency & Recovery Testing ..................................... 32
- **CHAPTER 6: CONCLUSION** ....................................................... 33
- **CHAPTER 7: SUMMARY** ............................................................ 34
- **REFERENCES** ........................................................................... 35
- **APPENDIX A: LIST OF ABBREVIATIONS** .................................... 36
- **APPENDIX B: SAMPLE API ENDPOINTS** ..................................... 37

---

## LIST OF TABLES

- Table 1.1: Comparison of Existing Financial & Tax Reconciliation Platforms
- Table 2.1: Feasibility Study Summary
- Table 2.2: Functional Requirements of Tax Reconcile AI
- Table 2.3: Non-Functional Requirements of Tax Reconcile AI
- Table 2.4: Use Case UC-01 – User Authentication & Role Verification
- Table 2.5: Use Case UC-02 – Financial Document Upload & Processing
- Table 2.6: Use Case UC-03 – Multi-Pass Reconciliation & Tax Compliance Audit
- Table 3.1: MongoDB Collection – `users`
- Table 3.2: MongoDB Collection – `documents`
- Table 3.3: MongoDB Collection – `transactions`
- Table 3.4: MongoDB Collection – `reconciliations`
- Table 3.5: MongoDB Collection – `audit_logs`
- Table 4.1: Technology Stack Summary
- Table 4.2: Multi-Pass Reconciliation Engine Tiers and Confidence Scores
- Table 4.3: Indian Statutory Tax Rules Enforced
- Table 5.1: Unit Testing – Core Engines & Services
- Table 5.2: Black Box Test Cases – Ingestion & Reconciliation UI
- Table 5.3: White Box Test Cases – Processing Recovery & Rule Pipelines

---

## LIST OF FIGURES

- Figure 1.1: High-Level Layered Architecture of Tax Reconcile AI
- Figure 3.1: System Architecture Diagram
- Figure 3.2: Level 0 DFD – Context Diagram
- Figure 3.3: Level 1 DFD – Ingestion, Reconciliation & Compliance Flow
- Figure 3.4: Sequence Diagram – Document Processing & Reconciliation
- Figure 4.1: Multi-Pass Reconciliation Decision Flow
- Figure 4.2: IQR Statistical Outlier Detection Boundary

---

# CHAPTER 1: INTRODUCTION

## 1.1 Overview and Motivation

Financial integrity is the cornerstone of corporate governance and personal tax compliance. Every business organization and taxpayer must periodically reconcile external banking records against internal accounting ledgers, vendor registers, and government tax credit statements (such as Form 26AS and Annual Information Statement (AIS) in India). Despite advances in enterprise software, a vast majority of small-to-medium enterprises (SMEs), chartered accountants, and tax consultants still rely on manual spreadsheet comparisons.

Traditional financial reconciliation workflows suffer from several critical bottlenecks:

1. **Manual Effort and Human Error:** Cross-referencing thousands of debit and credit rows in Excel using `VLOOKUP` or `XLOOKUP` formulas is slow and brittle. A single misplaced decimal or formatting mismatch invalidates formulas.
2. **Schema Heterogeneity:** Different banks and ERP platforms export statements with inconsistent column headers (e.g., `"Posting Date"` vs. `"Txn Date"`, `"Withdrawal"` vs. `"Debit"`, or signed `"Amount"`) and varied date/currency formats (`₹`, `$`, commas, and accounting parentheses `(500.00)`).
3. **Timing and Narrative Discrepancies:** A cheque issued on Friday may clear in the bank four days later, and bank narrations (`"NEFT/AX9921/VENDOR"`) rarely match internal ledger descriptions (`"Invoice #402 Payment"`). Exact spreadsheet lookups fail on these legitimate transactions.
4. **Undetected Fraud and Duplicates:** Duplicate reimbursements, repeated round-sum structuring (e.g., multiple ₹50,000 transfers), and abnormal spending bursts often go unnoticed during manual spot-checking.
5. **Statutory Non-Compliance Risks:** Under the Indian Income Tax Act (1961), breaches such as accepting ₹2,00,000 or more in cash in a single day (Section 269ST) or making cash business payments above ₹10,000 (Section 40A(3)) trigger severe penalties and expense disallowances.

**Tax Reconcile AI** was conceived to eliminate these inefficiencies by automating statement ingestion, deterministic multi-pass reconciliation, statistical anomaly screening, and statutory tax validation inside a single auditable platform.

### Why This Project?
- **Automated Schema Normalization:** Eliminates manual CSV/Excel column renaming prior to analysis.
- **Explainable Deterministic & Statistical Intelligence:** Uses transparent multi-pass matching and non-parametric IQR statistics rather than opaque black-box models, ensuring every flagged item can be defended during a statutory tax audit.
- **Built-in Indian Tax Compliance:** Directly encodes Income Tax Act rules across Financial Years (FY 2023–24, FY 2024–25, FY 2025–26).
- **Complete Audit Trail:** Logs every upload, inspection, processing run, and deletion with user identity and UTC timestamps.

```
┌────────────────────────────────────────────────────────────────────┐
│               PRESENTATION LAYER (React 19 + TypeScript)           │
│  Dashboard │ Documents │ Ledger │ Reconcile │ Anomalies │ Reports  │
└──────────────────────────────────┬─────────────────────────────────┘
                                   │ REST API (JSON / FormData + JWT)
┌──────────────────────────────────▼─────────────────────────────────┐
│             APPLICATION & BUSINESS LOGIC (FastAPI)                 │
│  Ingestion Mapper │ 4-Pass Reconciler │ IQR & Dup │ Tax Rule Engine│
└──────────────────────────────────┬─────────────────────────────────┘
                                   │ PyMongo Driver
┌──────────────────────────────────▼─────────────────────────────────┐
│                PERSISTENCE LAYER (MongoDB + Disk)                  │
│   users │ documents │ transactions │ reconciliations │ audit_logs  │
└────────────────────────────────────────────────────────────────────┘
```
*Figure 1.1: High-Level Layered Architecture of Tax Reconcile AI*

---

## 1.2 Objectives

The primary objectives of **Tax Reconcile AI** are:

1. **Automated Multi-Format Ingestion:** Support uploading, inspecting, and extracting financial transactions from CSV, Excel (`.xlsx`), JSON, and PDF statements with automatic column-alias detection and row-level validation.
2. **Multi-Pass Deterministic Reconciliation:** Implement a 4-tier matching engine capable of identifying exact matches, date-and-amount matches with differing descriptions, date-tolerance matches for clearing delays, amount mismatches, and `BANK_ONLY` / `LEDGER_ONLY` breaks.
3. **Statistical Anomaly & Duplicate Screening:** Detect unusually large transactions using Interquartile Range (IQR) bounds, flag repeated round-figure transfers, identify high-frequency daily bursts, and group deterministic duplicate signatures.
4. **Statutory Indian Tax Validation:** Evaluate financial records against configurable statutory rules for Section 80C, 80D, 80CCD(1B), 80TTA/TTB, Section 269ST, Section 40A(3), and TDS cross-source reconciliation.
5. **Audit-Ready Reporting:** Generate structured, downloadable reconciliation reports in both XLSX (with formula-injection protection and typed monetary cells) and formatted PDF formats.
6. **Secure Multi-User Architecture:** Enforce JWT-based authentication, Argon2id password hashing, Role-Based Access Control (`USER` and `ADMIN`), resource ownership verification, and append-only audit logging.

---

## 1.3 Summary of Similar Applications

| Platform | Key Features | Reconciliation Automation | Anomaly & Duplicate Detection | Indian Tax Rules | Limitations |
|---|---|---|---|---|---|
| **Tally Prime** | Full accounting suite, GST filing, basic bank reconciliation | Partial (rule-based manual import) | Limited | Yes (GST/TDS) | Desktop-centric; steep learning curve; no IQR statistical outlier engine |
| **Zoho Books** | Cloud accounting, bank feeds, invoicing | Moderate (bank feed rules) | Basic duplicate check | Yes | Proprietary SaaS lock-in; limited custom tolerance reconciliation diagnostics |
| **ClearTax** | ITR/GST filing, Form 26AS import, TDS reconciliation | Tax-return focused | No statistical IQR screening | Yes | Does not perform arbitrary Bank vs. Internal Ledger multi-pass reconciliation |
| **Excel / Spreadsheets** | Flexible tabular formulas (`VLOOKUP`, Pivot Tables) | Manual only | Manual conditional formatting | None | Prone to human error; breaks on date offsets and varying bank column names |
| **Tax Reconcile AI (Ours)** | Multi-format ingestion, 4-pass reconciler, IQR anomaly engine, duplicate hashing, Indian tax rules, PDF/XLSX export | **Full (4-Pass Heuristic)** | **Full (IQR + Round-Sum + Burst + Hash)** | **Yes (FY-versioned)** | Newly developed web platform; direct live bank Account Aggregator feeds planned for future release |

*Table 1.1: Comparison of Existing Financial & Tax Reconciliation Platforms*

---

## 1.4 Organization of the Project Report

- **Chapter 1 – Introduction:** Presents the motivation, problem domain, project objectives, and comparison with existing systems.
- **Chapter 2 – Software Requirement Analysis:** Details the feasibility study, functional and non-functional requirements, use cases, and module descriptions.
- **Chapter 3 – Software Design:** Illustrates the system architecture, Data Flow Diagrams (DFD), UML sequence/class interactions, and MongoDB database schemas.
- **Chapter 4 – Implementation and User Interface:** Documents the technology stack, core reconciliation/anomaly/tax algorithms, and frontend React/TypeScript implementation.
- **Chapter 5 – Software Testing:** Covers unit tests, black-box and white-box test cases, recovery testing, and validation results.
- **Chapter 6 – Conclusion:** Summarizes achievements, real-world applicability, and future scope.
- **Chapter 7 – Summary:** Provides a concise executive recap of the entire project.
- **Appendices:** Lists abbreviations and complete REST API endpoint specifications.

---

# CHAPTER 2: SOFTWARE REQUIREMENT ANALYSIS

## 2.1 Introduction to Requirement Analysis

Requirement analysis bridges stakeholder needs—specifically those of taxpayers, accountants, and financial auditors—and system engineering specifications. The primary requirement identified was eliminating manual pre-processing and providing explainable, auditable reconciliation outputs rather than opaque scores. The system supports two primary user roles: **Standard User (`USER`)**, who manages and audits their own financial documents, and **Administrator (`ADMIN`)**, who holds global oversight and user-management privileges.

---

## 2.2 Feasibility Study

| Feasibility Type | Description | Analysis | Conclusion |
|---|---|---|---|
| **Technical Feasibility** | Evaluates availability of React, FastAPI, Pandas, MongoDB, and PDF/XLSX libraries. | All chosen technologies (React 19, TypeScript, FastAPI, Python 3.12, Pandas, MongoDB, OpenPyXL, ReportLab) are mature, open-source, and well-supported. | **Feasible** |
| **Operational Feasibility** | Evaluates usability for accountants and non-technical users. | Automated column mapping and drag-and-drop upload eliminate manual data cleaning. Slide-over inspectors provide instant clarity before processing. | **Highly Feasible** |
| **Economic Feasibility** | Analyzes software licensing, development, and hosting costs. | Built entirely on open-source stacks without paid third-party LLM API dependencies for core matching/math. Deployable on standard cloud VMs and MongoDB Atlas. | **Cost-Effective** |
| **Legal Feasibility** | Evaluates data security, privacy, and financial audit compliance. | Argon2id password hashing, HS256 JWT authentication, strict per-user `owner_id` query isolation, and immutable `audit_logs` ensure data privacy and auditability. | **Feasible** |
| **Schedule Feasibility** | Evaluates delivery within the B.Tech project timeline. | Modular architecture allowed parallel frontend (React/TS) and backend (FastAPI/Algorithms) development with automated Pytest verification. | **Feasible** |

*Table 2.1: Feasibility Study Summary*

---

## 2.3 Functional Requirements

| S.No. | Requirement | Description |
|---|---|---|
| 1 | **User Registration & Authentication** | Users can register and log in using email and password. Passwords are hashed using Argon2id, and sessions are secured with JWT Bearer tokens. |
| 2 | **Role-Based Access Control (RBAC)** | Restricts document, transaction, reconciliation, and tax validation endpoints to resource owners (`USER`) or platform administrators (`ADMIN`). |
| 3 | **Multi-Format File Upload** | Users can drag-and-drop or browse CSV, XLSX, XLS, JSON, and PDF files. Backend enforces file size limits (`MAX_UPLOAD_BYTES`) and UUID filename prefixing. |
| 4 | **Document Schema Inspection** | Users can preview sheet names, row counts, detected column mappings, and sample row validation errors prior to full extraction. |
| 5 | **Transaction Extraction & Normalization** | Parses CSV, XLSX, and JSON files, normalizes dates (`YYYY-MM-DD`) and monetary values, and saves valid rows to MongoDB with atomic status transitions (`UPLOADED` $\rightarrow$ `PENDING` $\rightarrow$ `PROCESSED` / `FAILED`). |
| 6 | **Transaction Ledger & Filtering** | Displays extracted transactions per document with live search by description/merchant and debit/credit indicators. |
| 7 | **4-Pass Reconciliation Engine** | Reconciles a Bank document against a Ledger document with configurable `date_tolerance_days` and `amount_tolerance`, persisting results to MongoDB. |
| 8 | **Statistical Anomaly Detection** | Runs IQR outlier analysis, repeated round-sum detection, and daily frequency burst detection on transaction datasets. |
| 9 | **Duplicate Transaction Detection** | Groups identical transactions using normalized `(date, description, monetary_signature)` hashes into `UNIQUE`, `ORIGINAL`, and `POTENTIAL_DUPLICATE`. |
| 10 | **Statutory Tax Rule Validation** | Evaluates records against Indian Income Tax Act caps (80C, 80D, 80CCD(1B), 269ST, 40A(3), TDS) by Financial Year. |
| 11 | **Report Export (PDF & XLSX)** | Exports completed reconciliation summaries, matched pairs, and unmatched `BANK_ONLY`/`LEDGER_ONLY` tables as downloadable XLSX workbooks or PDF reports. |
| 12 | **Audit Logging** | Records critical system events (`DOCUMENT_UPLOADED`, `DOCUMENT_INSPECTED`, `DOCUMENT_DELETED`, auth events) in `audit_logs`. |

*Table 2.2: Functional Requirements of Tax Reconcile AI*

---

## 2.4 Non-Functional Requirements

| S.No. | Requirement | Description |
|---|---|---|
| 1 | **Security** | All protected routes require valid JWTs. Path traversal is prevented using `Path(filename).name`; XLSX exports sanitize formula-injection prefixes (`=`, `+`, `-`, `@`). |
| 2 | **Data Integrity & Recovery** | Failed processing runs automatically roll back partial transaction inserts and transition document status to `FAILED` for safe retry. |
| 3 | **Performance** | Asynchronous FastAPI endpoints and batch MongoDB inserts (`insert_many`) process multi-thousand-row statements in seconds. |
| 4 | **Explainability** | Every reconciliation match includes a `match_type`, `confidence_score`, `amount_variance`, and human-readable `notes`. |
| 5 | **Usability & Responsiveness** | Responsive SPA supporting desktop, tablet, and mobile viewports with dark/light theme switching and live loading/error states. |
| 6 | **Maintainability** | Strict separation between API routers, Pydantic schemas, domain engines, and React service wrappers, backed by TypeScript strict mode and Pytest suites. |

*Table 2.3: Non-Functional Requirements of Tax Reconcile AI*

---

## 2.5 Use Case Descriptions

| Field | Detail |
|---|---|
| **Use Case ID** | UC-01 |
| **Use Case Name** | User Authentication & Session Initialization |
| **Actor** | Taxpayer / Accountant (`USER`) or `ADMIN` |
| **Main Flow** | 1. User enters credentials on `LoginPage`. 2. Frontend sends `POST /api/auth/login`. 3. Backend verifies Argon2id hash and issues HS256 JWT. 4. Frontend stores token, fetches `GET /api/auth/me` and `GET /api/documents/`, and loads the Dashboard. |
| **Alternate Flow** | Invalid credentials return `401 Unauthorized`; frontend displays error banner and prevents dashboard access. |

*Table 2.4: Use Case UC-01 – User Authentication & Role Verification*

| Field | Detail |
|---|---|
| **Use Case ID** | UC-02 |
| **Use Case Name** | Financial Document Upload, Inspection & Extraction |
| **Actor** | Authenticated User |
| **Main Flow** | 1. User drops CSV/XLSX/JSON file into `UploadPanel`. 2. `POST /api/documents/upload` persists file on disk and metadata in MongoDB. 3. User clicks **Inspect** (`GET /api/documents/{id}/inspect`) to verify column mapping. 4. User clicks **Process** (`POST /api/documents/{id}/process`). 5. Backend atomically claims `PENDING`, extracts rows, saves to `transactions`, and marks `PROCESSED`. |
| **Exception Flow** | If parsing fails, backend rolls back transactions, marks status `FAILED`, and returns descriptive row-level errors. |

*Table 2.5: Use Case UC-02 – Financial Document Upload & Processing*

| Field | Detail |
|---|---|
| **Use Case ID** | UC-03 |
| **Use Case Name** | Multi-Pass Reconciliation & Statutory Tax Audit |
| **Actor** | Authenticated User / Auditor |
| **Main Flow** | 1. User selects Bank and Ledger documents on `ReconciliationPage` and sets tolerances. 2. `POST /api/reconciliation` executes the 4-pass engine and saves results in `reconciliations`. 3. User reviews `AnomaliesPage` (IQR + duplicates) and `ReportsPage` (`POST /api/tax-validation/documents/{id}/validate`). 4. User exports PDF/XLSX report. |

*Table 2.6: Use Case UC-03 – Multi-Pass Reconciliation & Tax Compliance Audit*

---

## 2.6 Module Descriptions

1. **Authentication & RBAC Module (`auth.py`, `auth_service.py`, `permissions.py`):** Manages registration, login, Argon2id hashing, JWT issuance/decoding, and role-based endpoint guards.
2. **Document Ingestion & Normalization Module (`documents.py`, `inspector.py`, `column_mapper.py`, `csv_processor.py`, `excel_processor.py`, `json_processor.py`, `data_validator.py`, `transaction_saver.py`):** Handles file validation, sheet previewing, column alias detection, numeric/date sanitization, and atomic transaction persistence.
3. **Reconciliation Engine Module (`reconciliation.py`, `reconciliation_engine.py`):** Executes deterministic multi-pass matching between bank and ledger transaction arrays and persists reconciliation history.
4. **Anomaly & Duplicate Detection Module (`anomalies.py`, `anomaly_detector.py`, `duplicate_detector.py`):** Performs IQR outlier detection, round-sum structuring checks, frequency burst analysis, and deterministic duplicate grouping.
5. **Statutory Tax Validation Module (`tax_validation.py`, `tax_rule_engine.py`):** Evaluates transactions, declared incomes, claimed deductions, and TDS entries against Financial Year-specific Indian Income Tax Act rules.
6. **Reporting & Audit Module (`report_generator.py`, `audit_service.py`):** Produces formatted PDF and XLSX reconciliation workbooks and writes immutable audit trail records to MongoDB.

---

# CHAPTER 3: SOFTWARE DESIGN

## 3.1 System Architecture Overview

```mermaid
flowchart TD
    subgraph Frontend ["Presentation Layer (React 19 + TypeScript + Vite)"]
        Pages["Pages: Login, Dashboard, Documents, Transactions, Reconciliation, Anomalies, Reports, Settings"]
        Comps["Components: UploadPanel, DocumentsTable, DocumentInspectModal, ProcessingPipeline, StatCards"]
        Services["Services: apiClient.ts (JWT Interceptor), auth.ts, documents.ts"]
        Pages --> Comps --> Services
    end

    subgraph API ["Application API Layer (FastAPI + Uvicorn)"]
        AuthAPI["/api/auth"]
        DocAPI["/api/documents"]
        RecAPI["/api/reconciliation"]
        AnomAPI["/api/anomalies"]
        TaxAPI["/api/tax-validation"]
    end

    subgraph Engines ["Domain & Business Logic Engines"]
        Ingest["Ingestion: Column Mapper, CSV/XLSX/JSON Processors, Validator"]
        Recon["4-Pass Reconciliation Engine & PDF/XLSX Report Generator"]
        Stats["Anomaly (IQR, Burst, Round-Sum) & Duplicate Hash Engine"]
        TaxEng["Indian Income Tax Rule Engine (FY 2023-26)"]
    end

    subgraph DB ["Persistence Layer (MongoDB + Local Storage)"]
        Disk[("uploads/ UUID Raw Files")]
        ColUsers[("users")]
        ColDocs[("documents")]
        ColTxns[("transactions")]
        ColRecs[("reconciliations")]
        ColAudit[("audit_logs")]
    end

    Services -->|HTTP REST / JSON / FormData| API
    AuthAPI --> ColUsers
    AuthAPI --> ColAudit
    DocAPI --> Ingest
    Ingest --> Disk
    Ingest --> ColDocs
    Ingest --> ColTxns
    DocAPI --> ColAudit
    RecAPI --> Recon
    Recon --> ColTxns
    Recon --> ColRecs
    AnomAPI --> Stats
    DocAPI --> Stats
    Stats --> ColTxns
    TaxAPI --> TaxEng
    TaxEng --> ColTxns
```
*Figure 3.1: System Architecture Diagram of Tax Reconcile AI*

---

## 3.2 Data Flow Diagrams

### Level 0 DFD – Context Diagram

```mermaid
flowchart LR
    User["Taxpayer / Accountant (USER)"] -->|Credentials, Files, Tolerances, Tax Declarations| Sys(("Tax Reconcile AI System"))
    Admin["System Administrator (ADMIN)"] -->|User & Oversight Requests| Sys
    Sys -->|Match Summaries, Anomalies, Tax Findings, PDF/XLSX Reports| User
    Sys -->|Global Audit Logs & Document Oversight| Admin
```
*Figure 3.2: Level 0 DFD – Context Diagram*

### Level 1 DFD – Main Data Flow

```mermaid
flowchart TD
    U["Authenticated User"] -->|1. Upload CSV/XLSX/JSON| P1["1.0 Ingestion & Validation"]
    P1 -->|Store File| D1[("Disk: uploads/")]
    P1 -->|Write Metadata| D2[("MongoDB: documents")]
    U -->|2. Trigger Extraction| P2["2.0 Column Mapping & Normalization"]
    D1 --> P2
    P2 -->|Batch Insert| D3[("MongoDB: transactions")]
    U -->|3. Configure & Run Match| P3["3.0 4-Pass Reconciliation"]
    D3 --> P3
    P3 -->|Save Run| D4[("MongoDB: reconciliations")]
    U -->|4. Run Audit| P4["4.0 Anomaly, Duplicate & Tax Validation"]
    D3 --> P4
    P4 -->|Findings & Flags| U
    D4 -->|5. Export| P5["5.0 PDF / XLSX Report Generator"]
    P5 -->|Downloadable File| U
```
*Figure 3.3: Level 1 DFD – Ingestion, Reconciliation & Compliance Flow*

---

## 3.3 UML Sequence Diagram – Document Processing & Reconciliation

```mermaid
sequenceDiagram
    actor User
    participant UI as React Frontend (UploadPanel / ReconciliationPage)
    participant API as FastAPI Backend
    participant Engine as Ingestion / Reconciliation Engine
    participant DB as MongoDB

    User->>UI: Drop CSV/XLSX file
    UI->>API: POST /api/documents/upload (FormData + JWT)
    API->>DB: Insert metadata (status: UPLOADED)
    API-->>UI: 201 Created {document_id}
    User->>UI: Click "Process"
    UI->>API: POST /api/documents/{id}/process
    API->>DB: Atomic update status -> PENDING
    API->>Engine: Map columns & normalize rows
    Engine-->>API: Validated transactions[]
    API->>DB: insert_many(transactions) & status -> PROCESSED
    API-->>UI: 200 OK {saved_transactions, invalid_rows}
    User->>UI: Select Bank & Ledger + Run Reconciliation
    UI->>API: POST /api/reconciliation
    API->>DB: Fetch transactions for both documents
    API->>Engine: Run 4-Pass Reconciliation
    Engine-->>API: Matches, Bank-Only, Ledger-Only, Summary
    API->>DB: Insert into reconciliations
    API-->>UI: 200 OK {reconciliation_id, summary, matches}
```
*Figure 3.4: Sequence Diagram – Document Processing & Reconciliation*

---

## 3.4 Database Design

Tax Reconcile AI uses **MongoDB** (`database: tax_reconcile`) with five core collections. Indexes are created on startup for fast querying and uniqueness constraints.

### Table 3.1: `users` Collection
| Field Name | Data Type | Key / Index | Description |
|---|---|---|---|
| `_id` | ObjectId | Primary Key | Auto-generated unique user identifier |



























| `name` | String | — | Full name of the registered user |
| `email` | String | Unique Index | Login email address |
| `hashed_password` | String | — | Argon2id password hash |
| `role` | String | — | Role enum: `USER` or `ADMIN` |
| `created_at` | DateTime | — | UTC account creation timestamp |

### Table 3.2: `documents` Collection
| Field Name | Data Type | Key / Index | Description |
|---|---|---|---|
| `_id` | ObjectId | Primary Key | Unique document identifier |
| `owner_id` | String | Indexed FK $\rightarrow$ `users` | Stringified `_id` of the owning user |
| `filename` | String | — | UUID-prefixed filename stored on disk |
| `original_filename` | String | — | Sanitized original uploaded filename |
| `file_type` | String | — | `CSV`, `XLSX`, `XLS`, `PDF`, or `JSON` |
| `document_type` | String | — | Classification (`OTHER`, bank/ledger) |
| `status` | String | — | Lifecycle state: `UPLOADED`, `PENDING`, `PROCESSED`, `FAILED` |
| `transaction_count` | Integer | — | Count of valid transactions persisted |
| `invalid_row_count` | Integer | — | Count of rows rejected during validation |
| `processing_errors` | Array | — | Row-level validation error details |
| `uploaded_at` | DateTime | — | UTC upload timestamp |

### Table 3.3: `transactions` Collection
| Field Name | Data Type | Key / Index | Description |
|---|---|---|---|
| `_id` | ObjectId | Primary Key | MongoDB internal record ID |
| `transaction_id` | String (UUID) | Unique ID | Deterministic application-level transaction UUID |
| `document_id` | String | Indexed FK $\rightarrow$ `documents` | Source document ID |
| `owner_id` | String | Indexed FK $\rightarrow$ `users` | Owning user ID for isolation |
| `transaction_date` | DateTime | — | Normalized transaction date |
| `description` | String | — | Transaction narration / particulars |
| `amount` | Float | — | Signed net monetary amount (nullable) |
| `debit` | Float | — | Withdrawal / debit amount (nullable) |
| `credit` | Float | — | Deposit / credit amount (nullable) |
| `balance` | Float | — | Running account balance (nullable) |
| `source_row` | Integer | — | Original row number in source file |

### Table 3.4: `reconciliations` Collection
| Field Name | Data Type | Key / Index | Description |
|---|---|---|---|
| `_id` | ObjectId | Primary Key | Unique reconciliation run identifier |
| `owner_id` | String | FK $\rightarrow$ `users` | User who executed the reconciliation |
| `bank_document_id` | String | FK $\rightarrow$ `documents` | Bank statement document ID |
| `ledger_document_id` | String | FK $\rightarrow$ `documents` | Internal ledger document ID |
| `date_tolerance_days` | Integer | — | Allowed clearing date offset in days |
| `amount_tolerance` | Float | — | Allowed monetary rounding variance |
| `summary` | Object | — | Counts & match rates (`matched_count`, `bank_only_count`, etc.) |
| `matches` | Array | — | Matched and amount-mismatched transaction pairs |
| `bank_only` | Array | — | Unmatched bank statement entries |
| `ledger_only` | Array | — | Unmatched ledger entries |
| `created_at` | DateTime | — | UTC timestamp of reconciliation run |

### Table 3.5: `audit_logs` Collection
| Field Name | Data Type | Key / Index | Description |
|---|---|---|---|
| `_id` | ObjectId | Primary Key | Audit event identifier |
| `action` | String | — | Event type (`DOCUMENT_UPLOADED`, `DOCUMENT_INSPECTED`, `DOCUMENT_DELETED`, etc.) |
| `user_id` | String | FK $\rightarrow$ `users` | Actor performing the action |
| `resource_type` | String | — | Target resource type (`document`, `user`) |
| `resource_id` | String | — | Target resource ID |
| `details` | Object | — | Contextual metadata (e.g., filename, file_type) |
| `created_at` | DateTime | — | UTC event timestamp |

---

# CHAPTER 4: IMPLEMENTATION AND USER INTERFACE

## 4.1 Technology Stack Used

| Layer | Technology | Version | Purpose |
|---|---|---|---|
| **Frontend** | React | 19.2.8 | Component-based Single Page Application UI |
| **Frontend** | TypeScript | 6.0.2 | Strict static typing for API contracts and financial arithmetic |
| **Frontend** | Vite | 8.3.0 | Fast ESM dev server, reverse proxy, and production bundler |
| **Frontend** | Native CSS3 | — | Custom design system with dark/light theme tokens |
| **Backend** | Python | 3.12 / 3.13 | Core backend runtime |
| **Backend** | FastAPI | 0.142.2 | Asynchronous REST API framework with OpenAPI docs |
| **Backend** | Uvicorn | 0.54.0 | High-performance ASGI server |
| **Backend** | Pydantic | 2.13.5 | Request/response schema validation and settings |
| **Data & Ingestion** | Pandas & NumPy | 3.0.6 / 2.5.3 | Tabular parsing, date normalization, and quantile math |
| **File & Report Gen** | OpenPyXL & ReportLab | 3.1.5 / Latest | Excel `.xlsx` ingestion and styled PDF/XLSX report exports |
| **Security** | PyJWT & `pwdlib` (Argon2) | 2.15.1 / 0.3.1 | Stateless JWT bearer auth and memory-hard password hashing |
| **Database** | MongoDB & PyMongo | 7.x / 4.18.2 | Flexible NoSQL document, transaction, and audit persistence |
| **Testing** | Pytest & `mongomock` | 9.1.1 | Isolated unit, API, and recovery test suite |

*Table 4.1: Technology Stack Summary*

---

## 4.2 Algorithmic & Analytical Architecture

### 1. Column Alias Normalization (`column_mapper.py`)
Incoming spreadsheets exhibit wide header diversity. The column mapper normalizes headers (lowercase, trim, replace `-`/`_` with spaces) and maps them against curated accounting aliases:
- `date`: `"date"`, `"transaction date"`, `"txn date"`, `"value date"`
- `description`: `"description"`, `"narration"`, `"particulars"`, `"remarks"`
- `amount` / `debit` / `credit`: `"withdrawal"`, `"deposit"`, `"txn amount"`
- `balance`, `entity`, `tds`: Mapped automatically for downstream tax and reconciliation engines.

### 2. Multi-Pass Deterministic Reconciliation (`reconciliation_engine.py`)
```
Bank Transactions                    Ledger Transactions
        │                                     │
        └──────────────────┬──────────────────┘
                           ▼
        [Pass 1: Exact Match (Confidence: 1.0)]
        Same Date + Same Amount (≤ tol) + Description Token Overlap ≥ 0.4
                           │ (Remaining Unmatched)
                           ▼
        [Pass 2: Date & Amount Match (Confidence: 0.9)]
        Same Date + Same Amount (≤ tol), differing descriptions
                           │ (Remaining Unmatched)
                           ▼
        [Pass 3: Date Tolerance Match (Confidence: 0.75)]
        Same Amount + |Date_bank - Date_ledger| ≤ date_tolerance_days
                           │ (Remaining Unmatched)
                           ▼
        [Pass 4: Amount Mismatch Diagnostics]
        Same Date + Matching Description, differing amounts
                           │ (Remaining Unmatched)
                           ▼
        [Pass 5: Residual Breaks -> BANK_ONLY & LEDGER_ONLY]
```
*Figure 4.1: Multi-Pass Reconciliation Decision Flow*

| Match Status / Type | Criteria | Confidence Score |
|---|---|---|
| `MATCHED` (`EXACT_MATCH`) | Same date, amount within tolerance, description match | `1.0` |
| `MATCHED` (`AMOUNT_AND_DATE_MATCH`) | Same date, amount within tolerance, differing narration | `0.9` |
| `POTENTIAL_MATCH` | Amount matches within `date_tolerance_days` clearing window | `0.75` |
| `AMOUNT_MISMATCH` | Same date & description, differing monetary value | Diagnostic Flag |
| `BANK_ONLY` / `LEDGER_ONLY` | Present in only one source after all passes | Unmatched Break |

*Table 4.2: Multi-Pass Reconciliation Engine Tiers and Confidence Scores*

### 3. Statistical Anomaly & Duplicate Engines
- **IQR Outlier Detection (`anomaly_detector.py`):** Evaluates absolute amounts, debits, and credits separately using quartiles $Q_1$ (25th percentile) and $Q_3$ (75th percentile):
  $$\text{IQR} = Q_3 - Q_1, \qquad \text{Upper Bound} = Q_3 + (1.5 \times \text{IQR})$$
  Values exceeding the upper bound are flagged as statistical outliers without assuming a normal distribution.
- **Repeated Round-Sum Structuring:** Flags recurring round-figure transactions (e.g., multiples of ₹5,000 / ₹10,000 / ₹50,000) meeting minimum occurrence thresholds.
- **Frequency Burst Detection:** Flags calendar dates where transaction volume exceeds `frequency_threshold`.
- **Deterministic Duplicate Hashing (`duplicate_detector.py`):** Computes canonical tuples `(normalized_date, normalized_description, monetary_signature)` to classify entries as `UNIQUE`, `ORIGINAL`, or `POTENTIAL_DUPLICATE`.

### 4. Indian Statutory Tax Rule Engine (`tax_rule_engine.py`)

| Statutory Section | Financial Year Scope | Statutory Threshold / Rule Enforced | Finding Severity |
|---|---|---|---|
| **Section 80C** | FY 2023–24 to 2025–26 | Deduction cap of ₹1,50,000 | `WARNING` / `INFO` |
| **Section 80D** | FY 2023–24 to 2025–26 | Health insurance cap: ₹25,000 (Individual) / ₹50,000 (Senior) | `WARNING` |
| **Section 80CCD(1B)** | FY 2023–24 to 2025–26 | Additional NPS deduction cap of ₹50,000 | `WARNING` |
| **Section 80TTA / 80TTB** | FY 2023–24 to 2025–26 | Savings interest cap: ₹10,000 / ₹50,000 (Senior) | `WARNING` |
| **Section 269ST** | FY 2023–24 to 2025–26 | Single-day cash receipt limit of ₹2,00,000 | `ERROR` |
| **Section 40A(3)** | FY 2023–24 to 2025–26 | Single cash business payment disallowance > ₹10,000 | `ERROR` |
| **TDS Reconciliation** | FY 2023–24 to 2025–26 | Form 26AS/AIS vs. books credit mismatch > ₹100 tolerance | `WARNING` |

*Table 4.3: Indian Statutory Tax Rules Enforced*

---

## 4.3 Frontend Implementation

The frontend is implemented as a modular **React 19 + TypeScript + Vite** Single Page Application with an obsidian dark / editorial light design system (`ThemeSwitcher.tsx`):

1. **Authentication (`LoginPage.tsx`):** Sign-in and registration interface communicating with `/api/auth/login` and `/api/auth/register`. Manages JWT storage and automatic `401` session invalidation via `apiClient.ts`.
2. **Dashboard Cockpit (`DashboardPage.tsx`):** Displays live KPI `StatCards` (Total Ingested, Extracted Transactions, Invalid Rows), the 4-stage `ProcessingPipeline` stepper, `QuickActions`, and chronological `ActivityFeed`.
3. **Documents Center (`DocumentsPage.tsx`, `UploadPanel.tsx`, `DocumentsTable.tsx`, `DocumentInspectModal.tsx`):**
   - `UploadPanel.tsx` supports drag-and-drop and click-to-browse `FormData` uploads to `POST /api/documents/upload`.
   - `DocumentsTable.tsx` syncs with `GET /api/documents/`, offers status/search filters, triggers extraction (`POST /api/documents/{id}/process`), opens the slide-over `DocumentInspectModal`, and deletes records (`DELETE /api/documents/{id}`).
4. **Transaction Ledger (`TransactionsPage.tsx`):** Fetches normalized transactions via `GET /api/documents/{id}/transactions` with document selection, live text search, and credit/debit formatting.
5. **Reconciliation Console (`ReconciliationPage.tsx`):** Lets users pair a Bank statement and Ledger document, configure date/amount tolerances, trigger `POST /api/reconciliation`, inspect historical runs (`GET /api/reconciliation`), and view matched vs. unmatched breaks.
6. **Anomaly & Duplicate Audit (`AnomaliesPage.tsx`):** Calls `GET /api/documents/{id}/anomalies` and `GET /api/documents/{id}/duplicates` to visualize IQR statistics, outlier transactions, round-sum flags, and duplicate groups.
7. **Tax Compliance & Reports (`ReportsPage.tsx`):** Fetches official statutory rules (`GET /api/tax-validation/rules`), runs `POST /api/tax-validation/documents/{id}/validate`, and surfaces `ERROR`/`WARNING`/`INFO` findings alongside reconciliation exports.
8. **Settings (`SettingsPage.tsx`):** Displays authenticated user profile details, live backend `/health` status, and appearance/API configuration.

---

# CHAPTER 5: SOFTWARE TESTING

## 5.1 Algorithmic & API Testing

Quality assurance was executed across both backend services (using **Pytest** with isolated in-memory `mongomock` databases via `conftest.py`) and frontend type-checking/bundling (`tsc -b` and `vite build`).

| Module / Suite | Scope Verified | Test Count | Status |
|---|---|---|---|
| `test_reconciliation_engine.py` | Exact, date/amount, tolerance, mismatch, residual breaks | 62+ tests | **Pass** |
| `test_reconciliation_api.py` | End-to-end API matching, ownership checks, XLSX/PDF exports | 7+ tests | **Pass** |
| `test_anomaly_detector.py` | IQR quartiles, debit/credit separation, round sums, bursts | 23 tests | **Pass** |
| `test_duplicate_detector.py` | Signature normalization, `ORIGINAL` vs `POTENTIAL_DUPLICATE` | 5 tests | **Pass** |
| `test_tax_rule_engine.py` | Sections 80C, 80D, 80CCD, 269ST, 40A(3), TDS, FY configs | 24 tests | **Pass** |
| `test_ingestion.py` & `test_excel_json_processing.py` | CSV, XLSX, JSON parsing, currency/date sanitization | 20+ tests | **Pass** |
| `test_auth.py` & `test_user_management_api.py` | Registration, login, JWT expiry, RBAC admin/user isolation | 16+ tests | **Pass** |
| `test_document_processing_recovery.py` | Atomic `PENDING` lock, rollback on failure, retry from `FAILED` | 11+ tests | **Pass** |
| Frontend `tsc -b` & `vite build` | Strict TypeScript compilation and 45-module production bundle | Full Build | **Pass (0 errors)** |

*Table 5.1: Unit & Integration Testing Summary*

---

## 5.2 Black Box Test Cases – Ingestion & Reconciliation UI

| TC ID | Test Description | Input | Expected Output | Result |
|---|---|---|---|---|
| **BB-01** | Valid CSV/XLSX Upload | Drag-and-drop valid `.csv` or `.xlsx` file while authenticated | HTTP `201 Created`; document appears in `DocumentsTable` with status `UPLOADED` | **Pass** |
| **BB-02** | Unsupported Extension | Upload `.docx` or `.exe` file | HTTP `400 Bad Request` (`Unsupported file type`); red error banner in `UploadPanel` | **Pass** |
| **BB-03** | Empty File Upload | Upload 0-byte `.csv` file | HTTP `400 Bad Request` (`Uploaded file is empty`) | **Pass** |
| **BB-04** | Inspect Before Process | Click **Inspect** on uploaded file | Slide-over modal displays sheet columns, auto-mapped fields, and top 5 sample rows | **Pass** |
| **BB-05** | Self-Reconciliation Guard | Select same document as both Bank and Ledger | HTTP `400 Bad Request` (`Cannot reconcile a document with itself`) | **Pass** |
| **BB-06** | Unauthenticated Access | Access dashboard or API without JWT | Redirected to `LoginPage`; API returns `401 Unauthorized` | **Pass** |

*Table 5.2: Black Box Test Cases – Ingestion & Reconciliation UI*

---

## 5.3 White Box Test Cases – Processing Recovery & Rule Pipelines

| TC ID | Test Description | Condition Tested | Expected Behavior | Result |
|---|---|---|---|---|
| **WB-01** | Duplicate Processing Lock | Concurrent `POST /process` on `PENDING` or `PROCESSED` doc | Atomic MongoDB query rejects second call with `409 Conflict` | **Pass** |
| **WB-02** | Transaction Rollback | Simulated DB failure mid-save during processing | Previously inserted transactions deleted; document marked `FAILED` for retry | **Pass** |
| **WB-03** | Cross-User Isolation | User A requests User B's `document_id` or `reconciliation_id` | Ownership check enforces `404 Not Found` for non-admin callers | **Pass** |
| **WB-04** | XLSX Formula Injection | Transaction description starts with `=SUM(A1)` | `report_generator.py` prefixes leading apostrophe `'=SUM(A1)` in workbook | **Pass** |
| **WB-05** | Insufficient IQR Samples | Document contains fewer than `min_samples_for_iqr` (4) rows | Returns `INSUFFICIENT_DATA` cleanly instead of dividing by zero | **Pass** |

*Table 5.3: White Box Test Cases – Processing Recovery & Rule Pipelines*

---

# CHAPTER 6: CONCLUSION

**Tax Reconcile AI** successfully addresses the core inefficiencies of manual financial statement reconciliation and statutory tax auditing. By unifying multi-format statement ingestion, a 4-pass deterministic reconciliation engine, non-parametric IQR anomaly detection, deterministic duplicate hashing, and Indian Income Tax statutory validation into a single web platform, the system eliminates spreadsheet fragility and reduces audit turnaround from days to seconds.

The platform achieves:
- **High-Precision Automated Matching:** Configurable date and amount tolerances resolve real-world bank clearing delays and narrative mismatches with clear confidence scores.
- **Audit-Grade Explainability:** Every match, outlier, duplicate cluster, and statutory tax flag is backed by transparent rules, statistical bounds, and immutable audit logs.
- **Full-Stack Security & Reliability:** Protected by Argon2id hashing, JWT authentication, per-user MongoDB isolation, atomic state transitions, and rollback recovery.
- **Ready-to-Use Deliverables:** Generates formula-safe `.xlsx` workbooks and styled `.pdf` audit reports directly from stored reconciliation runs.

### Future Scope
1. **Vision/OCR Extraction for Scanned PDFs:** Integrating OCR/Document AI pipelines to parse scanned image-based bank statements and physical vendor receipts.
2. **Account Aggregator (AA) Live Bank Feeds:** Connecting directly to RBI-licensed Account Aggregator APIs for real-time consent-based bank statement fetching.
3. **Interactive Manual Split-Matching UI:** Enabling auditors to manually pair one lump-sum bank payment against multiple ledger invoices directly in a split-pane UI.
4. **Containerized Cloud CI/CD:** Packaging services with Docker Compose, Nginx reverse proxy, and automated GitHub Actions pipelines for enterprise deployment.

---

# CHAPTER 7: SUMMARY

The **Tax Reconcile AI** project delivers an end-to-end automated solution for financial reconciliation, anomaly screening, and Indian statutory tax compliance. Built with a **React 19 + TypeScript + Vite** frontend and an asynchronous **Python FastAPI + MongoDB** backend, the system handles the entire financial audit lifecycle: uploading and inspecting raw CSV/XLSX/JSON files, normalizing diverse bank column schemas, persisting transactions atomically, executing 4-tier bank-vs-ledger reconciliation, detecting IQR statistical outliers and duplicate entries, validating Indian Income Tax Act rules (Sections 80C, 80D, 80CCD(1B), 269ST, 40A(3), and TDS), and exporting professional PDF/XLSX reports. Automated Pytest suites and strict TypeScript verification confirm the reliability, security, and practical readiness of the application.

---

# REFERENCES

1. FastAPI Documentation. (2025). *FastAPI: Modern, high-performance web framework for building APIs with Python*. Retrieved from https://fastapi.tiangolo.com
2. React Team. (2025). *React 19 Documentation: The Library for Web and Native User Interfaces*. Retrieved from https://react.dev
3. MongoDB Inc. (2025). *MongoDB Manual & PyMongo Driver Documentation*. Retrieved from https://www.mongodb.com/docs
4. Pandas Development Team. (2025). *pandas: Python Data Analysis Library*. Retrieved from https://pandas.pydata.org/docs
5. Income Tax Department, Government of India. *Income-tax Act, 1961 (Sections 40A(3), 80C, 80D, 80CCD, 269ST, TDS Provisions)*. Retrieved from https://www.incometax.gov.in
6. Tukey, J. W. (1977). *Exploratory Data Analysis* (Interquartile Range Outlier Method). Addison-Wesley.
7. Biryukov, A., Dinu, D., & Khovratovich, D. (2016). *Argon2: New Generation of Memory-Hard Functions for Password Hashing*. IEEE EuroS&P.
8. Jones, M., Bradley, J., & Sakimura, N. (2015). *JSON Web Token (JWT) – RFC 7519*. IETF.
9. ReportLab & OpenPyXL Documentation. *Programmatic PDF & Excel Generation in Python*. Retrieved from https://docs.reportlab.com and https://openpyxl.readthedocs.io

---

# APPENDIX A: LIST OF ABBREVIATIONS

| Abbreviation | Full Form |
|---|---|
| **AI** | Artificial Intelligence |
| **AIS** | Annual Information Statement |
| **API** | Application Programming Interface |
| **ASGI** | Asynchronous Server Gateway Interface |
| **CORS** | Cross-Origin Resource Sharing |
| **CSV** | Comma-Separated Values |
| **DFD** | Data Flow Diagram |
| **ER** | Entity Relationship |
| **ERP** | Enterprise Resource Planning |
| **FY** | Financial Year |
| **GST** | Goods and Services Tax |
| **HTTP** | Hypertext Transfer Protocol |
| **IQR** | Interquartile Range |
| **ITR** | Income Tax Return |
| **JSON** | JavaScript Object Notation |
| **JWT** | JSON Web Token |
| **NPS** | National Pension System |
| **OCR** | Optical Character Recognition |
| **PDF** | Portable Document Format |
| **RBAC** | Role-Based Access Control |
| **REST** | Representational State Transfer |
| **SPA** | Single Page Application |
| **TDS** | Tax Deducted at Source |
| **UI / UX** | User Interface / User Experience |
| **UML** | Unified Modeling Language |
| **UUID** | Universally Unique Identifier |
| **XLSX** | Microsoft Excel Open XML Spreadsheet |

---

# APPENDIX B: SAMPLE API ENDPOINTS

All protected endpoints require an `Authorization: Bearer <JWT>` header.

| Method | Endpoint | Role | Description |
|---|---|---|---|
| `GET` | `/health` | Public | Verify API server and MongoDB connectivity |
| `POST` | `/api/auth/register` | Public | Register a new user account |
| `POST` | `/api/auth/login` | Public | Authenticate credentials and issue JWT Bearer token |
| `GET` | `/api/auth/me` | Authenticated | Retrieve current authenticated user profile |
| `POST` | `/api/documents/upload` | Authenticated | Upload CSV/XLSX/XLS/JSON/PDF file (`multipart/form-data`) |
| `GET` | `/api/documents/` | Authenticated | List caller's uploaded documents with pagination |
| `GET` | `/api/documents/{id}` | Owner / Admin | Retrieve metadata for a specific document |
| `GET` | `/api/documents/{id}/inspect` | Owner / Admin | Preview sheet columns, auto-mapping, and sample row validation |
| `POST` | `/api/documents/{id}/process` | Owner / Admin | Extract, normalize, and persist transactions to MongoDB |
| `GET` | `/api/documents/{id}/transactions` | Owner / Admin | Fetch extracted transactions for a processed document |
| `DELETE` | `/api/documents/{id}` | Owner / Admin | Delete file from disk, metadata from DB, and log audit event |
| `POST` | `/api/reconciliation` | Owner / Admin | Run 4-pass reconciliation between bank and ledger documents |
| `GET` | `/api/reconciliation` | Authenticated | List prior saved reconciliation runs |
| `GET` | `/api/reconciliation/{id}` | Owner / Admin | Retrieve details of a specific reconciliation run |
| `GET` | `/api/reconciliation/{id}/export` | Owner / Admin | Export reconciliation run as `.xlsx` or `.pdf` |
| `POST` | `/api/anomalies/detect` | Authenticated | Run IQR, round-sum, and burst anomaly detection on raw payload |
| `GET` | `/api/documents/{id}/anomalies` | Owner / Admin | Run anomaly detection on a processed document's transactions |
| `GET` | `/api/documents/{id}/duplicates` | Owner / Admin | Detect deterministic duplicate transaction groups |
| `GET` | `/api/tax-validation/rules` | Authenticated | Retrieve statutory Indian Income Tax rules by Financial Year |
| `POST` | `/api/tax-validation/documents/{id}/validate` | Owner / Admin | Validate document transactions and declarations against tax rules |

