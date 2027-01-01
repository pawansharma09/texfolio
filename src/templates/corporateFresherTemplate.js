export const corporateFresherMainTex = `%-------------------------
% General Fresher / Corporate Resume (Single-Page ATS Template)
% Clean layout tailored for campus placements & corporate analyst roles
%------------------------

\\documentclass[a4paper,10pt]{article}

\\usepackage[empty]{fullpage}
\\usepackage{titlesec}
\\usepackage[usenames,dvipsnames]{color}
\\usepackage{enumitem}
\\usepackage[hidelinks]{hyperref}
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
  \\vspace{-3pt}\\scshape\\raggedright\\large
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
    \\textbf{\\Huge \\scshape Ananya Verma} \\\\ \\vspace{2pt}
    \\small New Delhi, IN $|$ +91 98111 22334 $|$ \\href{mailto:ananya.verma@email.com}{ananya.verma@email.com} $|$
    \\href{https://linkedin.com/in/ananyaverma}{linkedin.com/in/ananyaverma}
\\end{center}

%-----------CAREER OBJECTIVE-----------
\\section{Career Objective}
\\small{Detail-oriented recent graduate seeking an entry-level Business Analyst / Management Trainee role where analytical thinking, structured problem solving, and cross-functional collaboration drive measurable operational growth.}

%-----------EDUCATION-----------
\\section{Education}
  \\resumeSubHeadingListStart
    \\resumeSubheading
      {Shri Ram College of Commerce, University of Delhi}{New Delhi, IN}
      {B.Com (Honours) $|$ CGPA: 8.74/10.0 (First Division with Distinction)}{Aug 2022 -- May 2025}
    \\resumeSubheading
      {Delhi Public School, R.K. Puram}{New Delhi, IN}
      {CBSE Class XII (Commerce with Mathematics) $|$ Aggregate: 96.4\\%}{2022}
  \\resumeSubHeadingListEnd

%-----------INTERNSHIPS-----------
\\section{Internship Experience}
  \\resumeSubHeadingListStart
    \\resumeSubheading
      {Strategy \\& Operations Intern}{May 2024 -- Jul 2024}
      {Deloitte India}{Gurugram, IN}
      \\resumeItemListStart
        \\resumeItem{Conducted competitor benchmarking across 12 mid-market FMCG clients, synthesizing findings into a 24-slide executive steering deck.}
        \\resumeItem{Automated monthly variance tracking in Excel (Power Query \\& XLOOKUP), reducing manual reconciliation time by 45\\%.}
        \\resumeItem{Collaborated with 4 senior consultants to identify supply-chain cost savings estimated at INR 18 Lakhs annually.}
      \\resumeItemListEnd

    \\resumeSubheading
      {Marketing Research Intern}{Jun 2023 -- Aug 2023}
      {Hindustan Unilever (Campus Program)}{Remote, IN}
      \\resumeItemListStart
        \\resumeItem{Surveyed 320+ Gen-Z consumers on sustainable packaging preferences; presented actionable GTM recommendations to brand managers.}
        \\resumeItem{Tracked social campaign engagement KPIs weekly, lifting student webinar registrations by 28\\% over the prior quarter.}
      \\resumeItemListEnd
  \\resumeSubHeadingListEnd

%-----------ACADEMIC PROJECTS-----------
\\section{Academic Projects}
  \\resumeSubHeadingListStart
    \\resumeProjectHeading
      {\\textbf{Digital Payments Adoption in Tier-2 Cities} $|$ \\emph{Primary Survey \\& Excel Regression}}{Feb 2025}
      \\resumeItemListStart
        \\resumeItem{Analyzed responses from 250 small merchants to quantify drivers of QR-based credit adoption, earning Best Undergraduate Paper recognition.}
      \\resumeItemListEnd

    \\resumeProjectHeading
      {\\textbf{Personal Budgeting \\& Tax Planner Workbook} $|$ \\emph{Microsoft Excel, Macros, Power BI}}{Oct 2024}
      \\resumeItemListStart
        \\resumeItem{Built an automated dashboard comparing Old vs. New Indian tax regimes with dynamic scenario charts used by 90+ peers.}
      \\resumeItemListEnd
  \\resumeSubHeadingListEnd

%-----------LEADERSHIP & EXTRACURRICULARS-----------
\\section{Leadership \\& Activities}
  \\resumeSubHeadingListStart
    \\resumeSubheading
      {President, Finance \\& Investment Cell}{2024 -- 2025}
      {SRCC Student Union}{New Delhi, IN}
      \\resumeItemListStart
        \\resumeItem{Led a 40-member committee to organize the annual National Economics Conclave attracting 1,800+ student delegates and 14 corporate sponsors.}
        \\resumeItem{Hosted 8 hands-on financial modeling and corporate case-competition bootcamps for first-year undergraduates.}
      \\resumeItemListEnd
  \\resumeSubHeadingListEnd

%-----------SKILLS & CERTIFICATIONS-----------
\\section{Skills \\& Certifications}
 \\begin{itemize}[leftmargin=0.15in, label={}]
    \\small{\\item{
     \\textbf{Tools \\& Analytics}{: Microsoft Excel (Pivot Tables, Power Query, VBA), Power BI, SQL (Basics), Google Workspace, Canva} \\\\
     \\textbf{Core Competencies}{: Market Research, Financial Analysis, Stakeholder Communication, Presentation Design, Project Management} \\\\
     \\textbf{Certifications}{: Google Data Analytics Professional Certificate (2024), Bloomberg Market Concepts (2024)} \\\\
     \\textbf{Languages}{: English (Fluent), Hindi (Native)}
    }}
 \\end{itemize}

\\end{document}
`;

export const corporateCustomSty = `% corporate-theme.sty — Helper definitions for corporate resumes
\\ProvidesPackage{corporate-theme}[2025/01/01 Corporate Resume Helpers]
\\newcommand{\\highlight}[1]{\\textbf{#1}}
`;
