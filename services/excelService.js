// src/services/excelService.js - Simple Text Extraction from Excel
import * as XLSX from 'xlsx';

/**
 * Process Excel buffer and extract all text content
 * @param {Buffer} buffer - Excel file buffer
 * @returns {Object} - Extracted invoice data
 */
export const processExcelBuffer = async (buffer) => {
  try {
    // Read the Excel file from buffer
    const workbook = XLSX.read(buffer, { 
      type: 'buffer',
      cellStyles: true,
      cellFormulas: true,
      cellDates: true,
      cellNF: true,
      sheetStubs: true
    });

    // Get the first sheet
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];

    console.log('📊 Processing Excel sheet:', sheetName);
    console.log('📊 Sheet range:', sheet['!ref']);

    // Extract all text content from the Excel sheet
    const allText = extractAllTextFromSheet(sheet);
    
    console.log('📊 Extracted text length:', allText.length, 'characters');
    console.log('📊 Text preview:', allText.substring(0, 500) + '...');

    // Process the extracted text to find invoice data
    const extractedData = extractInvoiceDataFromText(allText);

    return extractedData;

  } catch (error) {
    console.error('❌ Excel processing error:', error.message);
    throw new Error(`Failed to process Excel file: ${error.message}`);
  }
};

/**
 * Extract all text content from Excel sheet
 * @param {Object} sheet - Excel sheet object
 * @returns {string} - All text content concatenated
 */
const extractAllTextFromSheet = (sheet) => {
  const textParts = [];
  
  // Get sheet range
  const range = XLSX.utils.decode_range(sheet['!ref'] || 'A1:A1');
  
  // Iterate through all cells and extract text
  for (let row = range.s.r; row <= range.e.r; row++) {
    const rowTexts = [];
    
    for (let col = range.s.c; col <= range.e.c; col++) {
      const cellAddress = XLSX.utils.encode_cell({ r: row, c: col });
      const cell = sheet[cellAddress];
      
      if (cell && cell.v !== undefined) {
        // Convert cell value to string
        let cellText = '';
        
        if (cell.t === 's') {
          // String cell
          cellText = String(cell.v);
        } else if (cell.t === 'n') {
          // Number cell
          cellText = String(cell.v);
        } else if (cell.t === 'd') {
          // Date cell
          cellText = cell.v.toISOString ? cell.v.toISOString().split('T')[0] : String(cell.v);
        } else if (cell.t === 'b') {
          // Boolean cell
          cellText = cell.v ? 'TRUE' : 'FALSE';
        } else {
          // Other cell types
          cellText = String(cell.v);
        }
        
        if (cellText.trim()) {
          rowTexts.push(cellText.trim());
        }
      }
    }
    
    // Join row texts with spaces and add to parts
    if (rowTexts.length > 0) {
      textParts.push(rowTexts.join(' '));
    }
  }
  
  // Join all parts with newlines to preserve some structure
  return textParts.join('\n');
};

/**
 * Extract invoice data from plain text using pattern matching
 * @param {string} text - All text content from Excel
 * @returns {Object} - Structured invoice data
 */
const extractInvoiceDataFromText = (text) => {
  console.log('🔍 Extracting invoice data from text...');

  const extractedData = {
    invoiceId: null,
    issueDate: null,
    currency: 'EUR',
    supplier: null,
    supplierAddress: null,
    buyer: null,
    buyerAddress: null,
    subtotal: null,
    tax: null,
    total: null,
    items: []
  };

  try {
    // Step 1: Extract invoice ID
    extractedData.invoiceId = extractInvoiceIdFromText(text);

    // Step 2: Extract date
    extractedData.issueDate = extractDateFromText(text);

    // Step 3: Extract currency
    extractedData.currency = extractCurrencyFromText(text);

    // Step 4: Extract parties (supplier and buyer)
    const parties = extractPartiesFromText(text);
    extractedData.supplier = parties.supplier;
    extractedData.supplierAddress = parties.supplierAddress;
    extractedData.buyer = parties.buyer;
    extractedData.buyerAddress = parties.buyerAddress;

    // Step 5: Extract line items
    extractedData.items = extractLineItemsFromText(text);

    // Step 6: Extract totals
    const totals = extractTotalsFromText(text);
    extractedData.subtotal = totals.subtotal;
    extractedData.tax = totals.tax;
    extractedData.total = totals.total;

    // Step 7: Apply fallbacks
    applyFallbacks(extractedData);

    console.log('✅ Text-based extraction completed:', {
      hasInvoiceId: !!extractedData.invoiceId,
      hasSupplier: !!extractedData.supplier,
      hasBuyer: !!extractedData.buyer,
      hasTotal: !!extractedData.total,
      itemCount: extractedData.items.length,
      currency: extractedData.currency
    });

    return extractedData;

  } catch (error) {
    console.error('❌ Text extraction error:', error.message);
    throw new Error(`Failed to extract invoice data from text: ${error.message}`);
  }
};

/**
 * Extract invoice ID from text using regex patterns
 * @param {string} text - Text content
 * @returns {string|null} - Invoice ID
 */
const extractInvoiceIdFromText = (text) => {
  // Patterns for invoice ID
  const patterns = [
    /(?:N°\s*de\s*facture|Invoice\s*(?:Number|#)|Facture\s*N°|INV)[\s:]*([A-Z0-9-]+)/i,
    /\b(INV-\d{4}-\d+)\b/i,
    /\b([A-Z]{2,4}-\d{4}-\d+)\b/i,
    /Invoice[\s:]+([A-Z0-9-]{5,})/i
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match && match[1]) {
      console.log('📋 Found invoice ID:', match[1]);
      return match[1].trim();
    }
  }

  return null;
};

/**
 * Extract date from text
 * @param {string} text - Text content
 * @returns {string|null} - Date in YYYY-MM-DD format
 */
const extractDateFromText = (text) => {
  // Patterns for dates
  const patterns = [
    /(?:Date|Datum)[\s:]*(\d{1,2}\/\d{1,2}\/\d{4})/i,
    /(\d{1,2}\/\d{1,2}\/\d{4})/g,
    /(\d{4}-\d{1,2}-\d{1,2})/g,
    /(\d{1,2}[-\.]\d{1,2}[-\.]\d{4})/g
  ];

  for (const pattern of patterns) {
    const matches = text.match(pattern);
    if (matches) {
      for (const match of matches) {
        let dateStr = match;
        if (pattern.source.includes('Date')) {
          // Extract the date part after the keyword
          const dateMatch = match.match(/(\d{1,2}\/\d{1,2}\/\d{4})/);
          if (dateMatch) dateStr = dateMatch[1];
        }
        
        const formattedDate = parseAndFormatDate(dateStr);
        if (formattedDate && isReasonableInvoiceDate(formattedDate)) {
          console.log('📋 Found date:', formattedDate);
          return formattedDate;
        }
      }
    }
  }

  return null;
};

/**
 * Extract currency from text
 * @param {string} text - Text content
 * @returns {string} - Currency code
 */
const extractCurrencyFromText = (text) => {
  const currencyPatterns = [
    { pattern: /€|EUR|euro/i, code: 'EUR' },
    { pattern: /\$|USD|dollar/i, code: 'USD' },
    { pattern: /£|GBP|pound/i, code: 'GBP' },
    { pattern: /¥|JPY|yen/i, code: 'JPY' }
  ];

  for (const { pattern, code } of currencyPatterns) {
    if (pattern.test(text)) {
      console.log('📋 Found currency:', code);
      return code;
    }
  }

  return 'EUR'; // Default
};

/**
 * Extract supplier and buyer from text
 * @param {string} text - Text content
 * @returns {Object} - {supplier, supplierAddress, buyer, buyerAddress}
 */
const extractPartiesFromText = (text) => {
  const lines = text.split('\n');
  let supplier = null;
  let supplierAddress = null;
  let buyer = null;
  let buyerAddress = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    const lineLower = line.toLowerCase();

    // Look for supplier (Vendeur section)
    if (lineLower.includes('vendeur') || (lineLower.includes('société') && !supplier)) {
      // Check next few lines for company name
      for (let j = i + 1; j < Math.min(i + 5, lines.length); j++) {
        const nextLine = lines[j].trim();
        if (nextLine && nextLine.toLowerCase().includes('société :')) {
          const companyMatch = nextLine.match(/société\s*:\s*(.+)/i);
          if (companyMatch && !supplier) {
            supplier = companyMatch[1].trim();
            console.log('📋 Found supplier:', supplier);
          }
        }
        if (nextLine && nextLine.toLowerCase().includes('adresse :')) {
          const addressMatch = nextLine.match(/adresse\s*:\s*(.+)/i);
          if (addressMatch && !supplierAddress) {
            supplierAddress = addressMatch[1].trim();
          }
        }
      }
    }

    // Look for buyer (Client section)
    if (lineLower.includes('client') && !buyer) {
      // Check next few lines for company name
      for (let j = i + 1; j < Math.min(i + 5, lines.length); j++) {
        const nextLine = lines[j].trim();
        if (nextLine && nextLine.toLowerCase().includes('société :')) {
          const companyMatch = nextLine.match(/société\s*:\s*(.+)/i);
          if (companyMatch && !buyer) {
            buyer = companyMatch[1].trim();
            console.log('📋 Found buyer:', buyer);
          }
        }
        if (nextLine && nextLine.toLowerCase().includes('adresse :')) {
          const addressMatch = nextLine.match(/adresse\s*:\s*(.+)/i);
          if (addressMatch && !buyerAddress) {
            buyerAddress = addressMatch[1].trim();
          }
        }
      }
    }
  }

  return { supplier, supplierAddress, buyer, buyerAddress };
};

/**
 * Extract line items from text
 * @param {string} text - Text content
 * @returns {Array} - Array of line items
 */
const extractLineItemsFromText = (text) => {
  const lines = text.split('\n');
  const items = [];
  let inItemsSection = false;

  for (const line of lines) {
    const trimmedLine = line.trim();
    if (!trimmedLine) continue;

    // Start of items section
    if (trimmedLine.toLowerCase().includes('description') && 
        trimmedLine.toLowerCase().includes('qté')) {
      inItemsSection = true;
      continue;
    }

    // End of items section
    if (inItemsSection && (
        trimmedLine.toLowerCase().includes('sous-total') ||
        trimmedLine.toLowerCase().includes('total ttc') ||
        trimmedLine.toLowerCase().includes('modalités'))) {
      break;
    }

    // Extract item if in items section
    if (inItemsSection) {
      // Look for lines that start with item descriptions
      // Pattern: Description + other fields
      const parts = trimmedLine.split(/\s+/);
      
      if (parts.length >= 3) {
        // Try to identify description and amounts
        let description = '';
        let quantity = '';
        let price = '';
        let total = '';

        // Find monetary values (containing € or numbers)
        const monetaryParts = parts.filter(part => 
          /€|[\d,]+\.?\d*/.test(part) && !/^\d{1,2}$/.test(part)
        );
        
        // Find description (text parts)
        const textParts = parts.filter(part => 
          /^[a-zA-ZÀ-ÿ]/.test(part) && !/%$/.test(part)
        );

        if (textParts.length > 0 && monetaryParts.length > 0) {
          description = textParts.join(' ');
          
          // Find quantity (small numbers)
          const quantityPart = parts.find(part => 
            /^\d{1,3}$/.test(part) && parseInt(part) <= 100
          );
          quantity = quantityPart || '1';

          // Extract monetary values
          if (monetaryParts.length >= 2) {
            price = cleanNumericValue(monetaryParts[0]);
            total = cleanNumericValue(monetaryParts[monetaryParts.length - 1]);
          } else if (monetaryParts.length === 1) {
            total = cleanNumericValue(monetaryParts[0]);
            price = total;
          }

          if (description && description.length > 3) {
            const item = { description, quantity, price, total };
            items.push(item);
            console.log('📋 Extracted line item:', item);
          }
        }
      }
    }
  }

  return items;
};

/**
 * Extract totals from text
 * @param {string} text - Text content
 * @returns {Object} - {subtotal, tax, total}
 */
const extractTotalsFromText = (text) => {
  const lines = text.split('\n');
  let subtotal = null;
  let tax = null;
  let total = null;

  for (const line of lines) {
    const trimmedLine = line.trim().toLowerCase();

    // Look for subtotal
    if (trimmedLine.includes('sous-total') && trimmedLine.includes('ht')) {
      const amounts = extractAmountsFromLine(line);
      if (amounts.length > 0) {
        subtotal = amounts[amounts.length - 1];
        console.log('📋 Found subtotal:', subtotal);
      }
    }

    // Look for tax
    if (trimmedLine.includes('tva totale') || 
        (trimmedLine.includes('tva') && trimmedLine.includes('total'))) {
      const amounts = extractAmountsFromLine(line);
      if (amounts.length > 0) {
        tax = amounts[amounts.length - 1];
        console.log('📋 Found tax:', tax);
      }
    }

    // Look for total
    if (trimmedLine.includes('total ttc') && !trimmedLine.includes('sous')) {
      const amounts = extractAmountsFromLine(line);
      if (amounts.length > 0) {
        total = amounts[amounts.length - 1];
        console.log('📋 Found total:', total);
      }
    }
  }

  return { subtotal, tax, total };
};

/**
 * Extract monetary amounts from a single line
 * @param {string} line - Text line
 * @returns {Array} - Array of cleaned amounts
 */
const extractAmountsFromLine = (line) => {
  const amounts = [];
  // Match patterns like €1,234.56 or 1234.56€ or 1,234.56
  const matches = line.match(/(?:€\s*)?[\d,]+\.?\d*(?:\s*€)?/g);
  
  if (matches) {
    for (const match of matches) {
      const cleaned = cleanNumericValue(match);
      if (parseFloat(cleaned) > 0) {
        amounts.push(cleaned);
      }
    }
  }
  
  return amounts;
};

/**
 * Apply fallbacks for missing data
 * @param {Object} extractedData - Extracted data object
 */
const applyFallbacks = (extractedData) => {
  if (!extractedData.invoiceId) {
    extractedData.invoiceId = `EXCEL-${Date.now().toString().slice(-6)}`;
  }

  if (!extractedData.issueDate) {
    extractedData.issueDate = new Date().toISOString().split('T')[0];
  }

  if (!extractedData.supplier) {
    extractedData.supplier = 'Unknown Supplier';
  }

  if (!extractedData.buyer) {
    extractedData.buyer = 'Unknown Buyer';
  }

  // Ensure all monetary values are properly formatted
  if (!extractedData.subtotal) extractedData.subtotal = '0.00';
  if (!extractedData.tax) extractedData.tax = '0.00';
  if (!extractedData.total) extractedData.total = '0.00';
};

/**
 * Clean and standardize numeric values
 * @param {string} value - Raw value
 * @returns {string} - Cleaned numeric value
 */
const cleanNumericValue = (value) => {
  if (!value) return '0.00';
  
  try {
    const cleaned = String(value)
      .replace(/[€$£¥\s]/g, '') // Remove currency symbols and spaces
      .replace(/,/g, '.') // Replace comma with dot for decimal
      .replace(/\.(?=.*\.)/g, '') // Remove all dots except the last one
      .replace(/[^\d.-]/g, ''); // Keep only digits, dots, and minus
    
    const num = parseFloat(cleaned);
    return isNaN(num) ? '0.00' : num.toFixed(2);
  } catch (error) {
    return '0.00';
  }
};

/**
 * Parse and format date from various formats
 * @param {string} dateStr - Date string
 * @returns {string|null} - Formatted date (YYYY-MM-DD) or null
 */
const parseAndFormatDate = (dateStr) => {
  if (!dateStr) return null;
  
  try {
    const cleanStr = String(dateStr).trim();
    
    // Try DD/MM/YYYY format (European style)
    const ddmmyyyyMatch = cleanStr.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (ddmmyyyyMatch) {
      const [, day, month, year] = ddmmyyyyMatch;
      const dayPadded = day.padStart(2, '0');
      const monthPadded = month.padStart(2, '0');
      return `${year}-${monthPadded}-${dayPadded}`;
    }

    // Try other date formats...
    const date = new Date(cleanStr);
    if (!isNaN(date.getTime())) {
      return date.toISOString().split('T')[0];
    }
  } catch (error) {
    console.error('Date parsing error:', error.message);
  }

  return null;
};

/**
 * Check if a date is reasonable for an invoice
 * @param {string} dateStr - Date string (YYYY-MM-DD)
 * @returns {boolean} - True if reasonable
 */
const isReasonableInvoiceDate = (dateStr) => {
  try {
    const date = new Date(dateStr);
    const now = new Date();
    const twoYearsAgo = new Date(now.getTime() - 2 * 365 * 24 * 60 * 60 * 1000);
    const oneYearFromNow = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);
    
    return date >= twoYearsAgo && date <= oneYearFromNow;
  } catch (error) {
    return false;
  }
};

/**
 * Validate if buffer contains valid Excel data
 * @param {Buffer} buffer - File buffer
 * @returns {boolean} - True if valid Excel file
 */
export const isValidExcelFile = (buffer) => {
  try {
    const workbook = XLSX.read(buffer, { type: 'buffer' });
    return workbook.SheetNames.length > 0;
  } catch (error) {
    console.error('❌ Excel validation error:', error.message);
    return false;
  }
};