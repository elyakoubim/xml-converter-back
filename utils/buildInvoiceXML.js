// src/utils/buildInvoiceXML.js - Updated with comprehensive null safety
import { create } from 'xmlbuilder2';

/**
 * Builds a comprehensive UBL-style invoice XML structure with null safety
 * @param {Object} data - Extracted invoice data
 * @returns {string} - XML string
 */
export const buildInvoiceXML = (data) => {
  try {
    // Helper function to safely format numbers
    const safeNumber = (value, defaultValue = '0.00') => {
      if (value === null || value === undefined || value === '') {
        return defaultValue;
      }
      const num = parseFloat(String(value).replace(/[^0-9.-]/g, ''));
      return isNaN(num) ? defaultValue : num.toFixed(2);
    };

    // Helper function to safely get string values
    const safeString = (value, defaultValue = '') => {
      return value && String(value).trim() || defaultValue;
    };

    // Helper function to safely format dates
    const safeDate = (value) => {
      if (!value) return new Date().toISOString().split('T')[0];
      
      try {
        // Try to parse the date
        const date = new Date(value);
        if (isNaN(date.getTime())) {
          return new Date().toISOString().split('T')[0];
        }
        return date.toISOString().split('T')[0];
      } catch (error) {
        return new Date().toISOString().split('T')[0];
      }
    };

    // Extract and sanitize data with safe defaults
    const invoiceId = safeString(data.invoiceId, `INV-${Date.now().toString().slice(-6)}`);
    const issueDate = safeDate(data.issueDate);
    const currency = safeString(data.currency, 'USD');
    const supplier = safeString(data.supplier, 'Unknown Supplier');
    const supplierAddress = safeString(data.supplierAddress, '');
    const buyer = safeString(data.buyer, 'Unknown Buyer');
    const buyerAddress = safeString(data.buyerAddress, '');
    const subtotal = safeNumber(data.subtotal);
    const tax = safeNumber(data.tax);
    const total = safeNumber(data.total);
    const items = Array.isArray(data.items) ? data.items : [];

    console.log('🔧 Building XML with safe values:', {
      invoiceId,
      issueDate,
      currency,
      supplier,
      buyer,
      subtotal,
      tax,
      total,
      itemCount: items.length
    });

    // Create root XML structure
    const root = create({ version: '1.0', encoding: 'UTF-8' })
      .ele('Invoice', {
        xmlns: 'urn:oasis:names:specification:ubl:schema:xsd:Invoice-2',
        'xmlns:cac': 'urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2',
        'xmlns:cbc': 'urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2',
      });

    // Basic invoice information
    root.ele('cbc:UBLVersionID').txt('2.1').up()
        .ele('cbc:ID').txt(escapeXml(invoiceId)).up()
        .ele('cbc:IssueDate').txt(issueDate).up()
        .ele('cbc:InvoiceTypeCode').txt('380').up() // Commercial invoice
        .ele('cbc:DocumentCurrencyCode').txt(escapeXml(currency)).up();

    // Supplier Party
    const supplierParty = root.ele('cac:AccountingSupplierParty').ele('cac:Party');
    
    supplierParty.ele('cac:PartyName')
      .ele('cbc:Name').txt(escapeXml(supplier)).up()
      .up();
    
    if (supplierAddress) {
      const supplierPostalAddress = supplierParty.ele('cac:PostalAddress');
      supplierPostalAddress.ele('cbc:StreetName').txt(escapeXml(supplierAddress)).up();
      
      // Try to extract city and country from address
      const addressParts = supplierAddress.split(',').map(part => part.trim());
      if (addressParts.length > 1) {
        const lastPart = addressParts[addressParts.length - 1];
        if (lastPart) {
          supplierPostalAddress.ele('cbc:CityName').txt(escapeXml(lastPart)).up();
        }
      }
      
      supplierPostalAddress.up();
    }
    
    supplierParty.up().up();

    // Customer Party
    const customerParty = root.ele('cac:AccountingCustomerParty').ele('cac:Party');
    
    customerParty.ele('cac:PartyName')
      .ele('cbc:Name').txt(escapeXml(buyer)).up()
      .up();
    
    if (buyerAddress) {
      const customerPostalAddress = customerParty.ele('cac:PostalAddress');
      customerPostalAddress.ele('cbc:StreetName').txt(escapeXml(buyerAddress)).up();
      
      // Try to extract city and country from address
      const addressParts = buyerAddress.split(',').map(part => part.trim());
      if (addressParts.length > 1) {
        const lastPart = addressParts[addressParts.length - 1];
        if (lastPart) {
          customerPostalAddress.ele('cbc:CityName').txt(escapeXml(lastPart)).up();
        }
      }
      
      customerPostalAddress.up();
    }
    
    customerParty.up().up();

    // Invoice Lines
    if (items.length > 0) {
      items.forEach((item, index) => {
        const itemDescription = safeString(item.description, `Item ${index + 1}`);
        const itemQuantity = safeNumber(item.quantity, '1');
        const itemPrice = safeNumber(item.price);
        const itemTotal = safeNumber(item.total);

        // Calculate line extension amount (prefer item total, fallback to quantity * price)
        let lineExtensionAmount = itemTotal;
        if (parseFloat(lineExtensionAmount) === 0) {
          const qty = parseFloat(itemQuantity);
          const price = parseFloat(itemPrice);
          lineExtensionAmount = (qty * price).toFixed(2);
        }

        const invoiceLine = root.ele('cac:InvoiceLine');
        
        invoiceLine.ele('cbc:ID').txt(String(index + 1)).up()
          .ele('cbc:InvoicedQuantity', { unitCode: 'EA' }).txt(itemQuantity).up()
          .ele('cbc:LineExtensionAmount', { currencyID: escapeXml(currency) }).txt(lineExtensionAmount).up();

        // Item details
        const itemElement = invoiceLine.ele('cac:Item');
        itemElement.ele('cbc:Description').txt(escapeXml(itemDescription)).up()
          .ele('cbc:Name').txt(escapeXml(itemDescription.substring(0, 50))).up() // Truncate name for compatibility
          .up();

        // Price details
        invoiceLine.ele('cac:Price')
          .ele('cbc:PriceAmount', { currencyID: escapeXml(currency) }).txt(itemPrice).up()
          .up();

        invoiceLine.up();
      });
    } else {
      // Add a default line item if none exist
      const defaultLine = root.ele('cac:InvoiceLine');
      defaultLine.ele('cbc:ID').txt('1').up()
        .ele('cbc:InvoicedQuantity', { unitCode: 'EA' }).txt('1.00').up()
        .ele('cbc:LineExtensionAmount', { currencyID: escapeXml(currency) }).txt(total).up()
        .ele('cac:Item')
          .ele('cbc:Description').txt('General Invoice Item').up()
          .ele('cbc:Name').txt('General Invoice Item').up()
          .up()
        .ele('cac:Price')
          .ele('cbc:PriceAmount', { currencyID: escapeXml(currency) }).txt(total).up()
          .up()
        .up();
    }

    // Tax Total (if tax is provided and greater than 0)
    const taxAmount = parseFloat(tax);
    if (taxAmount > 0) {
      const taxTotal = root.ele('cac:TaxTotal');
      taxTotal.ele('cbc:TaxAmount', { currencyID: escapeXml(currency) }).txt(tax).up();

      const taxSubtotal = taxTotal.ele('cac:TaxSubtotal');
      taxSubtotal.ele('cbc:TaxableAmount', { currencyID: escapeXml(currency) }).txt(subtotal).up()
        .ele('cbc:TaxAmount', { currencyID: escapeXml(currency) }).txt(tax).up();

      const taxCategory = taxSubtotal.ele('cac:TaxCategory');
      
      // Calculate tax percentage if possible
      const subtotalAmount = parseFloat(subtotal);
      let taxPercent = '20.00'; // Default to 20%
      if (subtotalAmount > 0 && taxAmount > 0) {
        taxPercent = ((taxAmount / subtotalAmount) * 100).toFixed(2);
      }

      taxCategory.ele('cbc:ID').txt('S').up() // Standard rate
        .ele('cbc:Percent').txt(taxPercent).up()
        .ele('cac:TaxScheme')
          .ele('cbc:ID').txt('VAT').up()
          .up()
        .up();

      taxSubtotal.up();
      taxTotal.up();
    }

    // Legal Monetary Total
    const legalMonetaryTotal = root.ele('cac:LegalMonetaryTotal');
    
    legalMonetaryTotal.ele('cbc:LineExtensionAmount', { currencyID: escapeXml(currency) }).txt(subtotal).up()
      .ele('cbc:TaxExclusiveAmount', { currencyID: escapeXml(currency) }).txt(subtotal).up()
      .ele('cbc:TaxInclusiveAmount', { currencyID: escapeXml(currency) }).txt(total).up()
      .ele('cbc:PayableAmount', { currencyID: escapeXml(currency) }).txt(total).up();

    legalMonetaryTotal.up();

    // Generate the final XML
    const xmlString = root.end({ 
      prettyPrint: true,
      indent: '  ',
      newline: '\n',
      allowEmptyTags: false
    });

    console.log('✅ XML generated successfully');
    return xmlString;

  } catch (error) {
    console.error('❌ XML building error:', error.message);
    
    // Return a minimal valid XML in case of error
    const fallbackXml = `<?xml version="1.0" encoding="UTF-8"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"
         xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
         xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <cbc:UBLVersionID>2.1</cbc:UBLVersionID>
  <cbc:ID>ERROR-${Date.now()}</cbc:ID>
  <cbc:IssueDate>${new Date().toISOString().split('T')[0]}</cbc:IssueDate>
  <cbc:InvoiceTypeCode>380</cbc:InvoiceTypeCode>
  <cbc:DocumentCurrencyCode>USD</cbc:DocumentCurrencyCode>
  
  <cac:AccountingSupplierParty>
    <cac:Party>
      <cac:PartyName>
        <cbc:Name>Error in Processing</cbc:Name>
      </cac:PartyName>
    </cac:Party>
  </cac:AccountingSupplierParty>
  
  <cac:AccountingCustomerParty>
    <cac:Party>
      <cac:PartyName>
        <cbc:Name>Unknown Customer</cbc:Name>
      </cac:PartyName>
    </cac:Party>
  </cac:AccountingCustomerParty>
  
  <cac:InvoiceLine>
    <cbc:ID>1</cbc:ID>
    <cbc:InvoicedQuantity unitCode="EA">1.00</cbc:InvoicedQuantity>
    <cbc:LineExtensionAmount currencyID="USD">0.00</cbc:LineExtensionAmount>
    <cac:Item>
      <cbc:Description>Error processing invoice data</cbc:Description>
      <cbc:Name>Error Item</cbc:Name>
    </cac:Item>
    <cac:Price>
      <cbc:PriceAmount currencyID="USD">0.00</cbc:PriceAmount>
    </cac:Price>
  </cac:InvoiceLine>
  
  <cac:LegalMonetaryTotal>
    <cbc:LineExtensionAmount currencyID="USD">0.00</cbc:LineExtensionAmount>
    <cbc:TaxExclusiveAmount currencyID="USD">0.00</cbc:TaxExclusiveAmount>
    <cbc:TaxInclusiveAmount currencyID="USD">0.00</cbc:TaxInclusiveAmount>
    <cbc:PayableAmount currencyID="USD">0.00</cbc:PayableAmount>
  </cac:LegalMonetaryTotal>
</Invoice>`;

    return fallbackXml;
  }
};

/**
 * Escape XML special characters
 * @param {string} text - Text to escape
 * @returns {string} - Escaped XML text
 */
const escapeXml = (text) => {
  if (!text) return '';
  
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
};

/**
 * Validate XML structure (basic validation)
 * @param {string} xmlString - XML string to validate
 * @returns {boolean} - True if valid basic structure
 */
export const validateInvoiceXML = (xmlString) => {
  try {
    // Basic checks
    if (!xmlString || typeof xmlString !== 'string') {
      return false;
    }

    // Check for required elements
    const requiredElements = [
      '<Invoice',
      '<cbc:ID>',
      '<cbc:IssueDate>',
      '<cac:AccountingSupplierParty>',
      '<cac:AccountingCustomerParty>',
      '<cac:LegalMonetaryTotal>',
      '</Invoice>'
    ];

    for (const element of requiredElements) {
      if (!xmlString.includes(element)) {
        console.error(`❌ Missing required XML element: ${element}`);
        return false;
      }
    }

    // Check for well-formed XML (basic)
    const openTags = (xmlString.match(/</g) || []).length;
    const closeTags = (xmlString.match(/>/g) || []).length;
    
    if (openTags !== closeTags) {
      console.error('❌ XML appears to be malformed (tag mismatch)');
      return false;
    }

    console.log('✅ XML validation passed');
    return true;

  } catch (error) {
    console.error('❌ XML validation error:', error.message);
    return false;
  }
};

/**
 * Extract summary information from generated XML
 * @param {string} xmlString - XML string
 * @returns {Object} - Summary information
 */
export const extractXMLSummary = (xmlString) => {
  try {
    const summary = {
      invoiceId: extractXMLValue(xmlString, '<cbc:ID>', '</cbc:ID>'),
      issueDate: extractXMLValue(xmlString, '<cbc:IssueDate>', '</cbc:IssueDate>'),
      currency: extractXMLValue(xmlString, 'currencyID="', '"'),
      supplier: extractXMLValue(xmlString, '<cac:AccountingSupplierParty>.*?<cbc:Name>', '</cbc:Name>'),
      buyer: extractXMLValue(xmlString, '<cac:AccountingCustomerParty>.*?<cbc:Name>', '</cbc:Name>'),
      total: extractXMLValue(xmlString, '<cbc:PayableAmount[^>]*>', '</cbc:PayableAmount>'),
      lineCount: (xmlString.match(/<cac:InvoiceLine>/g) || []).length
    };

    return summary;
  } catch (error) {
    console.error('❌ XML summary extraction error:', error.message);
    return {
      invoiceId: 'Unknown',
      issueDate: 'Unknown',
      currency: 'Unknown',
      supplier: 'Unknown',
      buyer: 'Unknown',
      total: 'Unknown',
      lineCount: 0
    };
  }
};

/**
 * Helper function to extract values from XML using regex
 * @param {string} xml - XML string
 * @param {string} startPattern - Start pattern
 * @param {string} endPattern - End pattern
 * @returns {string|null} - Extracted value
 */
const extractXMLValue = (xml, startPattern, endPattern) => {
  try {
    const regex = new RegExp(startPattern + '(.*?)' + endPattern, 'is');
    const match = xml.match(regex);
    return match ? match[1].trim() : null;
  } catch (error) {
    return null;
  }
};