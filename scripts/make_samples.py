from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor
from reportlab.lib.utils import simpleSplit
from pathlib import Path
import calendar, json, zipfile
root=Path(__file__).resolve().parent.parent
out=root/'public'/'samples'; out.mkdir(parents=True,exist_ok=True)
NAVY=HexColor('#162b4a'); BLUE=HexColor('#245bce')
def make(name,pages):
 c=canvas.Canvas(str(out/name),pagesize=(612,792));c.setTitle(name.replace('.pdf','').replace('-',' '));c.setAuthor('FileReady - fictional test data')
 for n,(title,lines) in enumerate(pages,1):
  c.setFillColor(NAVY);c.rect(0,710,612,82,fill=1,stroke=0)
  c.setFillColor(HexColor('#ffffff'));c.setFont('Helvetica-Bold',12);c.drawString(44,758,'FILEREADY  /  FICTIONAL TEST FILE')
  c.setFont('Helvetica',10);c.drawString(44,738,'Independent prototype. Not issued by a lender, bank or insurer.')
  c.setFillColor(NAVY);c.setFont('Helvetica-Bold',22);c.drawString(44,667,title)
  y=633
  for line in lines:
   if not line:y-=16;continue
   for wrapped in simpleSplit(line,'Helvetica',11,522):
    c.setFillColor(NAVY);c.setFont('Helvetica',11);c.drawString(44,y,wrapped);y-=18
   y-=6
  c.setStrokeColor(HexColor('#dbe2ec'));c.line(44,70,568,70);c.setFont('Helvetica',9);c.setFillColor(HexColor('#617087'));c.drawString(44,51,'FICTIONAL - No real borrower, account, policy or loan.');c.drawRightString(568,51,f'Page {n} of {len(pages)}');c.showPage()
 c.save()
make('conditional-approval.pdf',[('Conditional approval',[
 'File ID: FR-DEMO-001','Borrower name: Alex Morgan','Product: Illustrative 12-month personal bank-statement file','Issued: 2026-09-01','These are fictional loan-specific conditions, not the conditions of any real lender.','',
 '1. Provide bank statements from 2025-09 through 2026-08 for account ending 4821.','',
 '2. Provide business narrative.','',
 '3. Provide insurance declaration valid on 2026-09-06.','',
 '4. Confirm borrower name matches application across supporting documents.','',
 '5. Reconcile monthly qualifying income across income worksheet and application.'
])])
months=[f'{y}-{m:02}' for y in (2025,2026) for m in range(1,13) if '2025-09'<=f'{y}-{m:02}'<='2026-08']
def statement(month):
 y,m=map(int,month.split('-'));return ('Bank statement',['Institution: Example Demo Bank (fictional)','Account holder: Alex Morgan','Account ending: 4821',f'Statement start: {month}-01',f'Statement end: {month}-{calendar.monthrange(y,m)[1]}','', 'Opening balance: $35,000.00','Total deposits: $12,500.00','Total withdrawals: $10,000.00','Closing balance: $37,500.00','','Illustrative summary only. Not a bank-issued financial record.','Transactions and eligible income are outside this sample check.'])
make('bank-statements-11-months.pdf',[statement(m) for m in months if m!='2026-02'])
make('guideline-matrix-fictional.pdf',[('Example Lender guideline matrix',['Lender: Example Lender (fictional)','Product: Illustrative bank-statement program','Version date: 2025-07-15','','Page 1 describes the scope of this sample guideline.','It stands in for the product matrix a reviewer keeps beside a loan file.']),('Bank-statement documentation',['Lender: Example Lender (fictional)','','Income documentation options in this sample: 12 or 24 months of bank statements.','Statements should cover consecutive complete months for the same account.','','Not a real lending policy. A reviewer must confirm the lender, product and version.'])])
make('loan-application.pdf',[('Loan application',['Borrower name: Alex Morgan','File ID: FR-DEMO-001','Income period: 2025-09 through 2026-08','Monthly qualifying income: $9,200.00','','This is a simplified fictional application, not a completed URLA.'])])
make('insurance-expired.pdf',[('Insurance declaration',['Insured name: Alex Morgan','Policy effective: 2025-09-01','Policy expiration: 2026-08-31','Policy number: DEMO-NOT-VALID','','Fictional coverage dates for date-comparison testing only.'])])
make('income-worksheet-mismatch.pdf',[('Income worksheet',['Borrower name: Alex J Morgan','Income period: 2025-09 through 2026-08','Monthly qualifying income: $8,800.00','','Deliberately inconsistent name and income for review testing.','No underwriting or qualifying-income calculation is represented.'])])
make('correction-february-statement.pdf',[statement('2026-02')])
make('correction-business-narrative.pdf',[('Business narrative',['Borrower name: Alex Morgan','','Alex Morgan operates a fictional independent design business.','This document exists to test detection of a requested narrative.','A human reviewer must determine whether its contents satisfy a condition.'])])
make('correction-insurance.pdf',[('Insurance declaration',['Insured name: Alex Morgan','Policy effective: 2026-09-01','Policy expiration: 2027-08-31','Policy number: DEMO-NOT-VALID','','Fictional renewed coverage for the correction workflow.'])])
make('correction-income-worksheet.pdf',[('Income worksheet',['Borrower name: Alex Morgan','Income period: 2025-09 through 2026-08','Monthly qualifying income: $9,200.00','','Corrected test figures now match the fictional loan application.'])])
# A genuinely textless PDF tests the extraction safeguard.
c=canvas.Canvas(str(out/'unreadable-test.pdf'),pagesize=(612,792));c.setFillColor(HexColor('#f0f3f9'));c.rect(44,80,524,632,fill=1,stroke=0);c.setStrokeColor(HexColor('#c1cbdc'))
for y in range(140,650,24):c.line(85,y,480,y)
c.showPage();c.save()
make('demo-guide.pdf',[('Five-minute demonstration',[
 'All documents in this package are fictional.',
 '1. Choose Load demonstration. The app reads the actual PDFs.',
 '2. Run review. Inspect five conditions and guideline applicability.',
 '3. Open the missing-month result and inspect source pages.',
 '4. Add the February correction. Re-run to resolve missing coverage.',
 '5. Record a reviewer decision with a name and a reason.',
 '6. Export the review package and inspect the audit history.','',
 'Expected initial results: missing February 2026 statement; missing business narrative; expired insurance; borrower name variation; monthly income mismatch. Guideline applicability always requires human confirmation.','',
 'The guideline matrix is fictional too. With a real file, a person must confirm the lender, product and version.','',
 'This tool does not determine TRID, fair lending, HMDA, AML, ATR/QM, servicing or licensing compliance.','',
 'PDF text extraction is label-based and does not include OCR. Unsupported conditions are sent to human review. The audit is local and hash-linked, not independently authenticated or tamper-proof.'
])])
with zipfile.ZipFile(out/'fileready-demo-files.zip','w',zipfile.ZIP_DEFLATED) as z:
 for p in sorted(out.glob('*.pdf')):z.write(p,p.name)
print(f'Created {len(list(out.glob("*.pdf")))} PDF fixtures and a ZIP.')
