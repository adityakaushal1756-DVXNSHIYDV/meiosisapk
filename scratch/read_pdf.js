const fs = require('fs');
const { PDFParse } = require('pdf-parse');

const pdfPath = './QueueEngineConcept.pdf';

if (!fs.existsSync(pdfPath)) {
  console.error('PDF file not found at:', pdfPath);
  process.exit(1);
}

let dataBuffer = fs.readFileSync(pdfPath);
const parser = new PDFParse({ data: dataBuffer });

parser.getText().then(function(data) {
  console.log('--- METADATA ---');
  console.log(data.info);
  console.log('--- TEXT CONTENT ---');
  console.log(data.text);
  parser.destroy();
}).catch(err => {
  console.error('Error parsing PDF:', err);
  parser.destroy();
});

