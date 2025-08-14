// src/services/openaiAudioService.js
import OpenAI from 'openai';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { promisify } from 'util';

dotenv.config();

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

const writeFile = promisify(fs.writeFile);
const unlink = promisify(fs.unlink);

/**
 * Process audio buffer and extract invoice data
 * @param {Buffer} audioBuffer - Audio file buffer
 * @param {string} originalFilename - Original filename for format detection
 * @returns {Object} - Extracted invoice data
 */
export const processAudioBuffer = async (audioBuffer, originalFilename = 'audio.mp3') => {
  let tempFilePath = null;
  
  try {
    console.log('🎧 Processing audio buffer:', {
      size: `${(audioBuffer.length / 1024).toFixed(2)}KB`,
      filename: originalFilename
    });

    // Step 1: Save buffer to temporary file (required by OpenAI Whisper API)
    tempFilePath = await saveBufferToTempFile(audioBuffer, originalFilename);
    
    // Step 2: Transcribe audio to text using Whisper
    const transcriptionText = await transcribeAudioFile(tempFilePath);
    
    // Step 3: Extract invoice data from transcription
    const extractedData = await extractInvoiceDataFromTranscription(transcriptionText);
    
    console.log('✅ Audio processing completed successfully');
    return extractedData;

  } catch (error) {
    console.error('❌ Audio processing error:', error.message);
    throw new Error(`Failed to process audio file: ${error.message}`);
  } finally {
    // Step 4: Clean up temporary file
    if (tempFilePath) {
      try {
        await unlink(tempFilePath);
        console.log('🧹 Cleaned up temporary file:', tempFilePath);
      } catch (cleanupError) {
        console.warn('⚠️ Failed to clean up temporary file:', cleanupError.message);
      }
    }
  }
};

/**
 * Save audio buffer to temporary file
 * @param {Buffer} buffer - Audio buffer
 * @param {string} originalFilename - Original filename
 * @returns {string} - Path to temporary file
 */
const saveBufferToTempFile = async (buffer, originalFilename) => {
  try {
    // Get file extension from original filename
    const extension = path.extname(originalFilename).toLowerCase() || '.mp3';
    
    // Create temporary filename
    const timestamp = Date.now();
    const tempFilename = `temp_audio_${timestamp}${extension}`;
    const tempFilePath = path.join('/tmp', tempFilename);
    
    // Write buffer to temporary file
    await writeFile(tempFilePath, buffer);
    
    console.log('💾 Audio saved to temporary file:', tempFilePath);
    return tempFilePath;

  } catch (error) {
    console.error('❌ Failed to save audio buffer to temp file:', error.message);
    throw new Error(`Failed to save audio file: ${error.message}`);
  }
};

/**
 * Transcribe audio file using OpenAI Whisper
 * @param {string} filePath - Path to audio file
 * @returns {string} - Transcribed text
 */
const transcribeAudioFile = async (filePath) => {
  try {
    console.log('🎙️ Starting audio transcription...');

    // Create file stream for OpenAI API
    const audioFile = fs.createReadStream(filePath);
    
    // Call OpenAI Whisper API
    const transcription = await openai.audio.transcriptions.create({
      file: audioFile,
      model: 'whisper-1',
      response_format: 'verbose_json', // Get detailed response with timestamps
      temperature: 0.0, // Most accurate transcription
    });

    const transcribedText = transcription.text;
    
    console.log('✅ Audio transcription completed');
    console.log('📝 Transcribed text length:', transcribedText.length, 'characters');
    console.log('📝 Transcribed text preview:', transcribedText.substring(0, 200) + '...');
    
    // Log additional details if available
    if (transcription.language) {
      console.log('🌍 Detected language:', transcription.language);
    }
    if (transcription.duration) {
      console.log('⏱️ Audio duration:', transcription.duration, 'seconds');
    }

    return transcribedText;

  } catch (error) {
    console.error('❌ Audio transcription failed:', error.message);
    
    // Provide specific error messages for common issues
    if (error.message.includes('file_size_exceeded')) {
      throw new Error('Audio file is too large. Maximum size is 25MB.');
    } else if (error.message.includes('invalid_file_format')) {
      throw new Error('Unsupported audio format. Please use MP3, MP4, MPEG, MPGA, M4A, WAV, or WEBM.');
    } else if (error.message.includes('duration_exceeded')) {
      throw new Error('Audio file is too long. Maximum duration is 25 minutes.');
    } else {
      throw new Error(`Audio transcription failed: ${error.message}`);
    }
  }
};

/**
 * Extract invoice data from transcribed text using OpenAI GPT
 * @param {string} transcriptionText - Transcribed audio text
 * @returns {Object} - Structured invoice data
 */
const extractInvoiceDataFromTranscription = async (transcriptionText) => {
  try {
    console.log('🔍 Extracting invoice data from transcription...');

    const prompt = `
Analyze this transcribed audio text that contains invoice information and extract structured data. The text may contain spoken numbers, dates, company names, and product details.

Transcribed Text:
"${transcriptionText}"

Extract the following information and return ONLY a valid JSON object with no additional text:

{
  "invoiceId": "invoice number or ID mentioned",
  "issueDate": "date in YYYY-MM-DD format if mentioned",
  "supplier": "supplier/vendor name mentioned",
  "supplierAddress": "supplier address if mentioned",
  "buyer": "customer/buyer name mentioned", 
  "buyerAddress": "customer address if mentioned",
  "items": [
    {
      "description": "product/service description",
      "quantity": number,
      "price": number,
      "total": number
    }
  ],
  "subtotal": number,
  "tax": number, 
  "total": number,
  "currency": "currency mentioned (e.g., USD, EUR, dollars, euros)"
}

IMPORTANT RULES:
- Return ONLY valid JSON, no markdown, no explanations
- Convert spoken numbers to numeric values (e.g., "twenty-five" → 25)
- Convert spoken dates to YYYY-MM-DD format (e.g., "January 15th 2025" → "2025-01-15")
- If currency is spoken (dollars, euros, pounds), convert to code (USD, EUR, GBP)
- Use null for information not mentioned in the audio
- Be precise with monetary amounts
- Include all products/services mentioned
- Handle variations in speech (e.g., "invoice number", "bill number", "reference")
`;

    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      max_tokens: 2000,
      temperature: 0.1, // Low temperature for consistent extraction
      messages: [
        {
          role: 'user',
          content: prompt
        }
      ]
    });

    const content = response.choices[0].message.content;
    
    // Parse the JSON response
    try {
      let jsonString = content.trim();
      
      // Remove markdown code blocks if present
      if (jsonString.startsWith('```json')) {
        jsonString = jsonString.replace(/^```json\s*/, '').replace(/\s*```$/, '');
      } else if (jsonString.startsWith('```')) {
        jsonString = jsonString.replace(/^```\s*/, '').replace(/\s*```$/, '');
      }
      
      console.log('📊 Parsing extracted data...');
      const extractedData = JSON.parse(jsonString);
      
      // Validate and clean the data
      const cleanedData = validateAndCleanAudioData(extractedData, transcriptionText);
      
      console.log('✅ Invoice data extraction completed:', {
        hasInvoiceId: !!cleanedData.invoiceId,
        hasSupplier: !!cleanedData.supplier,
        hasBuyer: !!cleanedData.buyer,
        hasTotal: !!cleanedData.total,
        itemCount: cleanedData.items.length,
        currency: cleanedData.currency
      });
      
      return cleanedData;

    } catch (parseError) {
      console.error('❌ Failed to parse extracted data as JSON:', parseError);
      console.log('Raw response:', content);
      
      // Try to extract JSON from the content if it's embedded
      try {
        const jsonMatch = content.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const extractedData = JSON.parse(jsonMatch[0]);
          console.log('✅ Successfully extracted JSON from response');
          return validateAndCleanAudioData(extractedData, transcriptionText);
        }
      } catch (fallbackError) {
        console.error('❌ Fallback JSON extraction also failed:', fallbackError);
      }
      
      throw new Error('Invalid JSON response from OpenAI during data extraction');
    }

  } catch (error) {
    console.error('❌ Invoice data extraction failed:', error.message);
    throw new Error(`Failed to extract invoice data from transcription: ${error.message}`);
  }
};

/**
 * Validate and clean audio-extracted data
 * @param {Object} data - Raw extracted data
 * @param {string} originalText - Original transcription text
 * @returns {Object} - Cleaned and validated data
 */
const validateAndCleanAudioData = (data, originalText) => {
  const cleaned = {
    invoiceId: data.invoiceId || `AUDIO-${Date.now().toString().slice(-6)}`,
    issueDate: validateAndFormatDate(data.issueDate) || new Date().toISOString().split('T')[0],
    supplier: data.supplier || 'Unknown Supplier',
    supplierAddress: data.supplierAddress || null,
    buyer: data.buyer || 'Unknown Buyer',
    buyerAddress: data.buyerAddress || null,
    items: [],
    subtotal: parseFloat(data.subtotal) || 0,
    tax: parseFloat(data.tax) || 0,
    total: parseFloat(data.total) || 0,
    currency: normalizeCurrency(data.currency) || 'USD',
    // Store original transcription for reference
    originalTranscription: originalText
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

  // Recalculate totals if needed and items exist
  if (cleaned.total === 0 && cleaned.items.length > 0) {
    const calculatedTotal = cleaned.items.reduce((sum, item) => sum + item.total, 0);
    if (calculatedTotal > 0) {
      cleaned.total = calculatedTotal;
      
      // Estimate subtotal and tax if not provided
      if (cleaned.subtotal === 0) {
        cleaned.subtotal = calculatedTotal * 0.833; // Assuming ~20% tax
        cleaned.tax = calculatedTotal - cleaned.subtotal;
      }
    }
  }

  // Ensure all monetary values are properly formatted
  cleaned.subtotal = parseFloat(cleaned.subtotal.toFixed(2));
  cleaned.tax = parseFloat(cleaned.tax.toFixed(2));
  cleaned.total = parseFloat(cleaned.total.toFixed(2));

  return cleaned;
};

/**
 * Validate and format date string
 * @param {string} dateStr - Date string
 * @returns {string|null} - Formatted date (YYYY-MM-DD) or null
 */
const validateAndFormatDate = (dateStr) => {
  if (!dateStr) return null;
  
  try {
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return null;
    
    // Check if date is reasonable (within 2 years)
    const now = new Date();
    const twoYearsAgo = new Date(now.getTime() - 2 * 365 * 24 * 60 * 60 * 1000);
    const oneYearFromNow = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);
    
    if (date >= twoYearsAgo && date <= oneYearFromNow) {
      return date.toISOString().split('T')[0];
    }
    
    return null;
  } catch (error) {
    return null;
  }
};

/**
 * Normalize currency from spoken text to currency code
 * @param {string} currency - Currency string
 * @returns {string} - Currency code
 */
const normalizeCurrency = (currency) => {
  if (!currency) return 'USD';
  
  const currencyStr = currency.toLowerCase().trim();
  
  // Map spoken currencies to codes
  const currencyMap = {
    'dollars': 'USD',
    'dollar': 'USD',
    'usd': 'USD',
    'us dollars': 'USD',
    'euros': 'EUR',
    'euro': 'EUR',
    'eur': 'EUR',
    'pounds': 'GBP',
    'pound': 'GBP',
    'gbp': 'GBP',
    'british pounds': 'GBP',
    'yen': 'JPY',
    'japanese yen': 'JPY',
    'jpyc': 'JPY',
    'francs': 'CHF',
    'swiss francs': 'CHF',
    'chf': 'CHF'
  };
  
  return currencyMap[currencyStr] || currency.toUpperCase();
};

/**
 * Get supported audio formats
 * @returns {Array} - Array of supported formats
 */
export const getSupportedAudioFormats = () => {
  return [
    'mp3', 'mp4', 'mpeg', 'mpga', 'm4a', 'wav', 'webm', 'ogg'
  ];
};

/**
 * Validate audio file format
 * @param {string} filename - Original filename
 * @returns {boolean} - True if format is supported
 */
export const isValidAudioFormat = (filename) => {
  const extension = path.extname(filename).toLowerCase().replace('.', '');
  const supportedFormats = getSupportedAudioFormats();
  return supportedFormats.includes(extension);
};

/**
 * Get audio file size limit in bytes
 * @returns {number} - Size limit in bytes (25MB)
 */
export const getAudioSizeLimit = () => {
  return 25 * 1024 * 1024; // 25MB
};

/**
 * Validate audio buffer size
 * @param {Buffer} buffer - Audio buffer
 * @returns {boolean} - True if size is within limits
 */
export const isValidAudioSize = (buffer) => {
  const limit = getAudioSizeLimit();
  return buffer.length <= limit;
};