export const dataAiMainTex = `%-------------------------
% Data / AI Analyst Resume (ATS-Friendly LaTeX Template)
% Includes \\pdfgentounicode=1 and glyphtounicode for clean text extraction
% Includes inline math rendered via KaTeX in Instant Preview
%------------------------

\\documentclass[letterpaper,10pt]{article}

\\usepackage[empty]{fullpage}
\\usepackage{titlesec}
\\usepackage[usenames,dvipsnames]{color}
\\usepackage{enumitem}
\\usepackage[hidelinks]{hyperref}
\\usepackage{amsmath,amssymb}
\\usepackage{tabularx}
\\input{glyphtounicode}

\\addtolength{\\oddsidemargin}{-0.5in}
\\addtolength{\\evensidemargin}{-0.5in}
\\addtolength{\\textwidth}{1in}
\\addtolength{\\topmargin}{-.55in}
\\addtolength{\\textheight}{1.1in}

\\urlstyle{same}
\\raggedbottom
\\raggedright
\\setlength{\\tabcolsep}{0in}

\\titleformat{\\section}{
  \\vspace{-4pt}\\scshape\\raggedright\\large
}{}{0em}{}[\\color{black}\\titlerule \\vspace{-5pt}]

\\pdfgentounicode=1

\\newcommand{\\resumeItem}[1]{\\item\\small{{#1 \\vspace{-2pt}}}}
\\newcommand{\\resumeSubheading}[4]{
  \\vspace{-2pt}\\item
    \\begin{tabular*}{0.97\\textwidth}[t]{l@{\\extracolsep{\\fill}}r}
      \\textbf{#1} & #2 \\\\
      \\textit{\\small#3} & \\textit{\\small #4} \\\\
    \\end{tabular*}\\vspace{-7pt}
}
\\newcommand{\\resumeProjectHeading}[2]{
  \\item
    \\begin{tabular*}{0.97\\textwidth}{l@{\\extracolsep{\\fill}}r}
      \\small#1 & #2 \\\\
    \\end{tabular*}\\vspace{-7pt}
}
\\newcommand{\\resumeSubHeadingListStart}{\\begin{itemize}[leftmargin=0.15in, label={}]}
\\newcommand{\\resumeSubHeadingListEnd}{\\end{itemize}}
\\newcommand{\\resumeItemListStart}{\\begin{itemize}}
\\newcommand{\\resumeItemListEnd}{\\end{itemize}\\vspace{-5pt}}

\\begin{document}

%----------HEADING----------
\\begin{center}
    \\textbf{\\Huge \\scshape Priya Nair} \\\\ \\vspace{2pt}
    \\small Mumbai, IN $|$ +91 98201 55440 $|$ \\href{mailto:priya.nair@email.com}{priya.nair@email.com} $|$
    \\href{https://linkedin.com/in/priyanair-ai}{linkedin.com/in/priyanair-ai} $|$
    \\href{https://github.com/priyanair-ml}{github.com/priyanair-ml}
\\end{center}

%-----------SUMMARY-----------
\\section{Summary}
\\small{Data \\& AI Analyst specializing in predictive modeling, experimentation, and LLM evaluation pipelines. Experienced turning multi-million-row SQL warehouses into executive KPI dashboards and measurable revenue impact.}

%-----------EXPERIENCE-----------
\\section{Experience}
  \\resumeSubHeadingListStart

    \\resumeSubheading
      {Data \\& AI Analyst}{Jun 2023 -- Present}
      {Swiggy}{Bengaluru, IN}
      \\resumeItemListStart
        \\resumeItem{Built a churn propensity XGBoost pipeline on 28M customer sessions, lifting 30-day retention by 6.4\\% and generating \\$1.2M incremental annual GMV.}
        \\resumeItem{Designed an automated RAG evaluation harness scoring faithfulness and latency across 1,500 support queries; boosted retrieval accuracy from $0.71$ to $0.89$ NDCG@10 ($F_1 = 0.87$).}
        \\resumeItem{Automated weekly executive cohort reporting in dbt, BigQuery, and Looker, saving 14 analyst hours per week across 5 regional teams.}
      \\resumeItemListEnd

    \\resumeSubheading
      {Business Intelligence Intern}{Jan 2023 -- May 2023}
      {PhonePe}{Mumbai, IN}
      \\resumeItemListStart
        \\resumeItem{Analyzed merchant onboarding drop-off funnels with SQL window functions and A/B hypothesis testing ($p < 0.01$), improving KYC completion by 11.2\\%.}
        \\resumeItem{Forecasted daily UPI transaction spikes using Prophet and seasonal decomposition, lowering forecast MAPE from 9.8\\% to 4.3\\%.}
      \\resumeItemListEnd

  \\resumeSubHeadingListEnd

%-----------PROJECTS-----------
\\section{Selected AI \\& Analytics Projects}
  \\resumeSubHeadingListStart
    \\resumeProjectHeading
      {\\textbf{FinLens — Earnings Call Sentiment \\& RAG Copilot} $|$ \\emph{Python, Gemini API, pgvector, FastAPI}}{Nov 2024}
      \\resumeItemListStart
        \\resumeItem{Indexed 420+ quarterly transcripts with hybrid BM25 + dense vector embeddings ($\\alpha = 0.65$), delivering cited answers in under 1.8s median latency.}
        \\resumeItem{Curated a 300-question benchmark reducing hallucinated numerical claims from 14\\% to 2.1\\% via grounded citation verification.}
      \\resumeItemListEnd

    \\resumeProjectHeading
      {\\textbf{Pricing Elasticity Simulator} $|$ \\emph{Python, scikit-learn, CausalML, Streamlit}}{Jul 2024}
      \\resumeItemListStart
        \\resumeItem{Modeled SKU-level price sensitivity $\\varepsilon = \\frac{\\partial Q / Q}{\\partial P / P}$ using double machine learning across 18 months of retail transactions.}
        \\resumeItem{Identified 12\\% margin upside across 40 underpriced SKUs validated via geo-split holdout experiment.}
      \\resumeItemListEnd
  \\resumeSubHeadingListEnd

%-----------EDUCATION-----------
\\section{Education}
  \\resumeSubHeadingListStart
    \\resumeSubheading
      {Indian Institute of Technology Bombay}{Mumbai, IN}
      {B.S. in Statistics and Data Science (CPI: 8.85/10.0)}{Aug 2019 -- May 2023}
  \\resumeSubHeadingListEnd

%-----------SKILLS-----------
\\section{Technical Skills}
 \\begin{itemize}[leftmargin=0.15in, label={}]
    \\small{\\item{
     \\textbf{Languages \\& Data}{: Python, SQL (BigQuery, PostgreSQL, Snowflake), R, dbt, Apache Spark} \\\\
     \\textbf{ML \\& GenAI}{: scikit-learn, XGBoost, PyTorch, LangGraph, RAG Evaluation, Embeddings, Prompt Engineering} \\\\
     \\textbf{Analytics \\& BI}{: Tableau, Looker, Power BI, Streamlit, A/B Testing, Causal Inference, Time-Series Forecasting} \\\\
     \\textbf{Engineering}{: Git, Docker, Airflow, FastAPI, MLflow, Weights \\& Biases}
    }}
 \\end{itemize}

\\end{document}
`;

export const dataAiBib = `@article{lewis2020rag,
  author  = {Patrick Lewis and Ethan Perez and Aleksandra Piktus},
  title   = {Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks},
  journal = {NeurIPS},
  year    = {2020}
}

@article{chen2016xgboost,
  author  = {Tianqi Chen and Carlos Guestrin},
  title   = {XGBoost: A Scalable Tree Boosting System},
  journal = {KDD},
  year    = {2016}
}
`;
