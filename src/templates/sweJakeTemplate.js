export const sweJakeMainTex = `%-------------------------
% Resume in LaTeX (Jake-Style ATS Template)
% License: MIT
% Optimized for single-page ATS parsing
%------------------------

\\documentclass[letterpaper,10pt]{article}

\\usepackage{latexsym}
\\usepackage[empty]{fullpage}
\\usepackage{titlesec}
\\usepackage{marvosym}
\\usepackage[usenames,dvipsnames]{color}
\\usepackage{verbatim}
\\usepackage{enumitem}
\\usepackage[hidelinks]{hyperref}
\\usepackage{fancyhdr}
\\usepackage[english]{babel}
\\usepackage{tabularx}
\\input{glyphtounicode}

\\pagestyle{fancy}
\\fancyhf{}
\\fancyfoot{}
\\renewcommand{\\headrulewidth}{0pt}
\\renewcommand{\\footrulewidth}{0pt}

% Adjust margins
\\addtolength{\\oddsidemargin}{-0.5in}
\\addtolength{\\evensidemargin}{-0.5in}
\\addtolength{\\textwidth}{1in}
\\addtolength{\\topmargin}{-.55in}
\\addtolength{\\textheight}{1.1in}

\\urlstyle{same}
\\raggedbottom
\\raggedright
\\setlength{\\tabcolsep}{0in}

% Sections formatting
\\titleformat{\\section}{
  \\vspace{-4pt}\\scshape\\raggedright\\large
}{}{0em}{}[\\color{black}\\titlerule \\vspace{-5pt}]

% Ensure generated PDF is machine readable / ATS parsable
\\pdfgentounicode=1

% Custom commands
\\newcommand{\\resumeItem}[1]{
  \\item\\small{
    {#1 \\vspace{-2pt}}
  }
}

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
    \\textbf{\\Huge \\scshape Aarav Mehta} \\\\ \\vspace{2pt}
    \\small Bengaluru, IN $|$ +91 98765 43210 $|$ \\href{mailto:aarav.mehta@email.com}{aarav.mehta@email.com} $|$
    \\href{https://linkedin.com/in/aaravmehta}{linkedin.com/in/aaravmehta} $|$
    \\href{https://github.com/aaravmehta}{github.com/aaravmehta}
\\end{center}

%-----------EDUCATION-----------
\\section{Education}
  \\resumeSubHeadingListStart
    \\resumeSubheading
      {National Institute of Technology Karnataka}{Surathkal, IN}
      {B.Tech in Computer Science and Engineering (CGPA: 8.92/10.0)}{Aug 2021 -- May 2025}
      \\resumeItemListStart
        \\resumeItem{Relevant Coursework: Data Structures, Algorithms, Operating Systems, Distributed Systems, DBMS, Machine Learning.}
      \\resumeItemListEnd
  \\resumeSubHeadingListEnd

%-----------EXPERIENCE-----------
\\section{Experience}
  \\resumeSubHeadingListStart

    \\resumeSubheading
      {Software Engineer Intern}{May 2024 -- Aug 2024}
      {Atlassian}{Bengaluru, IN}
      \\resumeItemListStart
        \\resumeItem{Engineered a Redis-backed query caching layer for Jira workflow APIs in TypeScript and Node.js, cutting p95 latency from 420ms to 118ms across 14M daily requests.}
        \\resumeItem{Automated canary rollback alerts using OpenTelemetry and Prometheus, reducing mean time to recovery (MTTR) by 38\\% during peak release cycles.}
        \\resumeItem{Authored 45+ integration tests and refactored PostgreSQL indexing migrations, eliminating 2 recurring deadlock incidents in production.}
      \\resumeItemListEnd

    \\resumeSubheading
      {Backend Engineering Intern}{May 2023 -- Jul 2023}
      {Razorpay}{Bengaluru, IN}
      \\resumeItemListStart
        \\resumeItem{Built an idempotent webhook retry dispatcher in Go handling 85K+ settlement events/hour with 99.98\\% delivery reliability.}
        \\resumeItem{Optimized Kafka consumer batching and serialization overhead, decreasing compute costs by \\$1,800/month in staging and production clusters.}
      \\resumeItemListEnd

  \\resumeSubHeadingListEnd

%-----------PROJECTS-----------
\\section{Projects}
    \\resumeSubHeadingListStart
      \\resumeProjectHeading
          {\\textbf{DistKV — Distributed Key-Value Store} $|$ \\emph{Go, Raft, gRPC, Docker}}{Jan 2025 -- Mar 2025}
          \\resumeItemListStart
            \\resumeItem{Implemented Raft leader election, log replication, and snapshotting from scratch supporting 5-node cluster fault tolerance with sub-15ms write quorum.}
            \\resumeItem{Benchmarked linearizable reads under simulated packet loss using Jepsen-style fault injection scripts; sustained 12K ops/sec on local containers.}
          \\resumeItemListEnd

      \\resumeProjectHeading
          {\\textbf{QueryPulse — SQL Explain Visualizer} $|$ \\emph{React, TypeScript, PostgreSQL, Vite}}{Sep 2024 -- Nov 2024}
          \\resumeItemListStart
            \\resumeItem{Developed an interactive execution-plan flamegraph analyzer that flags sequential scans and recommends composite indexes for real PostgreSQL logs.}
            \\resumeItem{Adopted by 600+ developers on GitHub (190+ stars) with zero-backend browser parsing and one-click shareable permalinks.}
          \\resumeItemListEnd
    \\resumeSubHeadingListEnd

%-----------TECHNICAL SKILLS-----------
\\section{Technical Skills}
 \\begin{itemize}[leftmargin=0.15in, label={}]
    \\small{\\item{
     \\textbf{Languages}{: TypeScript, JavaScript, Go, Python, Java, C++, SQL} \\\\
     \\textbf{Frameworks \\& Libraries}{: React, Next.js, Node.js, FastAPI, Express, gRPC, Tailwind CSS} \\\\
     \\textbf{Cloud \\& Infrastructure}{: Docker, Kubernetes, AWS (EC2, S3, RDS), GitHub Actions, Terraform, Prometheus} \\\\
     \\textbf{Databases \\& Messaging}{: PostgreSQL, Redis, MongoDB, Apache Kafka, ClickHouse}
    }}
 \\end{itemize}

%-----------ACHIEVEMENTS-----------
\\section{Achievements \\& Leadership}
 \\resumeSubHeadingListStart
    \\resumeProjectHeading
      {\\textbf{ICPC Asia Amritapuri Regionalist} $|$ \\emph{Ranked Top 85 out of 4,200+ teams}}{Dec 2023}
    \\resumeProjectHeading
      {\\textbf{Open Source Maintainer, NITK Web Club} $|$ \\emph{Mentored 30+ student contributors}}{2023 -- 2025}
 \\resumeSubHeadingListEnd

\\end{document}
`;

export const sweMacrosSty = `% resume-macros.sty — Optional reusable macros for modular resumes
\\ProvidesPackage{resume-macros}[2025/01/01 TeXFolio Resume Macros]

% Usage: \\input{resume-macros.sty} or \\usepackage{resume-macros}
\\newcommand{\\metric}[1]{\\textbf{#1}}
\\newcommand{\\techstack}[1]{\\emph{#1}}
\\newcommand{\\sep}{\\ $|$\\ }
`;

export const sweReferencesBib = `@inproceedings{ongaro2014raft,
  author    = {Diego Ongaro and John Ousterhout},
  title     = {In Search of an Understandable Consensus Algorithm},
  booktitle = {USENIX Annual Technical Conference},
  year      = {2014}
}
`;

export const sweNotesTex = `% Cover letter draft (multi-file example)
% Switch back to main.tex to preview your primary resume.
\\documentclass[11pt,letterpaper]{article}
\\usepackage[margin=1in]{geometry}
\\usepackage[hidelinks]{hyperref}
\\input{glyphtounicode}
\\pdfgentounicode=1

\\begin{document}
\\begin{center}
  \\textbf{\\Large Aarav Mehta} \\\\
  \\small Bengaluru, IN $|$ aarav.mehta@email.com $|$ +91 98765 43210
\\end{center}

\\vspace{12pt}
Dear Hiring Manager,

I am excited to apply for the Software Engineer role. During my internships at Atlassian and Razorpay, I focused on low-latency distributed APIs, caching systems, and reliable webhook delivery.

Thank you for your time and consideration.

Sincerely, \\\\
\\textbf{Aarav Mehta}
\\end{document}
`;
