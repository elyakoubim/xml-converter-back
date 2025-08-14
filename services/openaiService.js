import OpenAI from 'openai';
import dotenv from 'dotenv';

dotenv.config();

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

/**
 * Analyzes a document image using OpenAI Vision API and extracts structured invoice data
 * @param {string} imageUrl - URL of the image to analyze
 * @returns {Object} - Structured invoice data
 */
export const analyzeDocumentWithOpenAI = async (imageUrl) => {
  const prompt = `
Analyze this invoice/document image and extract the following information. Return ONLY a valid JSON object with no additional text, explanations, or markdown formatting:

{
  "invoiceId": "invoice number or ID",
  "issueDate": "date in YYYY-MM-DD format",
  "supplier": "supplier/vendor name",
  "supplierAddress": "supplier address",
  "buyer": "customer/buyer name", 
  "buyerAddress": "customer address",
  "items": [
    {
      "description": "item description",
      "quantity": number,
      "price": number,
      "total": number
    }
  ],
  "subtotal": number,
  "tax": number, 
  "total": number,
  "currency": "currency code (e.g., USD, EUR)"
}

IMPORTANT RULES:
- Return ONLY valid JSON, no markdown code blocks, no explanations
- Extract only information clearly visible in the document
- Use null for missing fields
- Convert dates to YYYY-MM-DD format
- Extract numbers as numeric values (not strings)
- For items array, include all line items found
- Be precise with monetary amounts and calculations
- Do not include any text before or after the JSON object
`;

  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      max_tokens: 2000,
      temperature: 0.1, // Low temperature for more consistent extraction
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: prompt },
            {
              type: "image_url",
              image_url: {
                url: imageUrl,
              },
            },
          ],
        },
      ],
    });

    const content = response.choices[0].message.content;
    
    // Parse the JSON response - handle markdown code blocks
    try {
      let jsonString = content.trim();
      
      // Remove markdown code blocks if present
      if (jsonString.startsWith('```json')) {
        jsonString = jsonString.replace(/^```json\s*/, '').replace(/\s*```$/, '');
      } else if (jsonString.startsWith('```')) {
        jsonString = jsonString.replace(/^```\s*/, '').replace(/\s*```$/, '');
      }
      
      console.log('Cleaned JSON string length:', jsonString.length);
      
      const extractedData = JSON.parse(jsonString);
      
      // Validate and clean the data
      return validateAndCleanData(extractedData);
    } catch (parseError) {
      console.error('Failed to parse OpenAI response as JSON:', parseError);
      console.log('Raw response:', content);
      
      // Try to extract JSON from the content if it's embedded
      try {
        const jsonMatch = content.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const extractedData = JSON.parse(jsonMatch[0]);
          console.log('Successfully extracted JSON from response');
          return validateAndCleanData(extractedData);
        }
      } catch (fallbackError) {
        console.error('Fallback JSON extraction also failed:', fallbackError);
      }
      
      throw new Error('Invalid JSON response from OpenAI');
    }

  } catch (error) {
    console.error("Error in OpenAI document analysis:", error);
    throw new Error(`Failed to analyze document: ${error.message}`);
  }
};

/**
 * Validates and cleans the extracted data
 * @param {Object} data - Raw extracted data
 * @returns {Object} - Cleaned and validated data
 */
const validateAndCleanData = (data) => {
  const cleaned = {
    invoiceId: data.invoiceId || `INV-${Date.now()}`,
    issueDate: data.issueDate || new Date().toISOString().split('T')[0],
    supplier: data.supplier || 'Unknown Supplier',
    supplierAddress: data.supplierAddress || null,
    buyer: data.buyer || 'Unknown Buyer',
    buyerAddress: data.buyerAddress || null,
    items: [],
    subtotal: parseFloat(data.subtotal) || 0,
    tax: parseFloat(data.tax) || 0,
    total: parseFloat(data.total) || 0,
    currency: data.currency || 'USD'
  };

  // Clean and validate items
  if (Array.isArray(data.items)) {
    cleaned.items = data.items.map((item, index) => ({
      description: item.description || `Item ${index + 1}`,
      quantity: parseFloat(item.quantity) || 1,
      price: parseFloat(item.price) || 0,
      total: parseFloat(item.total) || 0
    }));
  }

  // Recalculate total if needed
  if (cleaned.total === 0 && cleaned.items.length > 0) {
    cleaned.total = cleaned.items.reduce((sum, item) => sum + item.total, 0);
  }

  return cleaned;
};