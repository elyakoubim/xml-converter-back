// src/controllers/invoiceController.js
import { 
  uploadBufferToCloudinary, 
  processPdfBuffer,
  getOptimizedImageUrl,
  testCloudinaryConnection 
} from '../services/cloudinaryService.js';
import { analyzeDocumentWithOpenAI } from '../services/openaiService.js';
import { processExcelBuffer, isValidExcelFile } from '../services/excelService.js';
import { processAudioBuffer, isValidAudioFormat, isValidAudioSize } from '../services/openaiAudioService.js';
import { buildInvoiceXML } from '../utils/buildInvoiceXML.js';

// Helper function to determine file type from mimetype
const getFileTypeFromMimetype = (mimetype) => {
  if (mimetype === 'application/pdf') {
    return 'pdf';
  } else if (mimetype.startsWith('image/')) {
    return 'image';
  } else if (mimetype.includes('spreadsheet') || 
             mimetype.includes('excel') || 
             mimetype === 'application/vnd.ms-excel' ||
             mimetype === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
             mimetype === 'text/csv' ||
             mimetype === 'application/csv') {
    return 'excel';
  } else if (mimetype.startsWith('audio/')) {
    return 'audio';
  } else {
    return 'unknown';
  }
};

export const handleUpload = async (req, res) => {
  try {
    const file = req.file;
    if (!file?.buffer || !file?.mimetype) {
      return res.status(400).json({ error: 'No file received or file corrupted.' });
    }

    const { mimetype, buffer, originalname, size } = file;
    
    // Determine file type
    const fileType = getFileTypeFromMimetype(mimetype);
    
    console.log('Processing file:', { 
      mimetype, 
      fileType,
      originalname, 
      size: `${(size / 1024).toFixed(2)}KB`,
      bufferSize: buffer.length 
    });

    // Handle Excel files
    if (fileType === 'excel') {
      console.log('Processing Excel file from buffer...');
      
      try {
        // Validate Excel file first
        if (!isValidExcelFile(buffer)) {
          return res.status(422).json({ 
            error: 'Invalid Excel file',
            message: 'The uploaded file is not a valid Excel document.',
            fileType: fileType
          });
        }

        // Process Excel file using text extraction
        const extractedData = await processExcelBuffer(buffer);
        
        console.log('✅ Excel processed successfully');
        
        // Build XML output
        console.log('Building XML from extracted Excel data...');
        const xml = buildInvoiceXML(extractedData);

        // Success response for Excel
        return res.json({ 
          message: 'Excel document processed successfully',
          fileType: fileType,
          mimetype: mimetype,
          originalUrl: null, // No URL for Excel files
          analysisImageUrl: null, // No image analysis needed
          extractedData: extractedData,
          xml: xml,
          processingSteps: {
            uploaded: true,
            converted: 'text_extraction',
            analyzed: true,
            xmlGenerated: true
          }
        });

      } catch (excelError) {
        console.error('❌ Excel processing failed:', excelError.message);
        return res.status(422).json({ 
          error: 'Excel processing failed', 
          message: 'Unable to process Excel file. Please check the file format and content.',
          details: excelError.message,
          fileType: fileType
        });
      }
    }

    // Handle Audio files
    if (fileType === 'audio') {
      console.log('Processing audio file from buffer...');
      
      try {
        // Validate audio format
        if (!isValidAudioFormat(originalname)) {
          return res.status(422).json({ 
            error: 'Invalid audio format',
            message: 'Supported formats: MP3, MP4, MPEG, MPGA, M4A, WAV, WEBM',
            fileType: fileType,
            supportedFormats: ['mp3', 'mp4', 'mpeg', 'mpga', 'm4a', 'wav', 'webm']
          });
        }

        // Validate audio size (25MB limit for OpenAI Whisper)
        if (!isValidAudioSize(buffer)) {
          return res.status(422).json({ 
            error: 'Audio file too large',
            message: 'Maximum audio file size is 25MB for transcription.',
            fileType: fileType,
            maxSize: '25MB',
            currentSize: `${(size / (1024 * 1024)).toFixed(2)}MB`
          });
        }

        // Process audio file using OpenAI Whisper
        const extractedData = await processAudioBuffer(buffer, originalname);
        
        console.log('✅ Audio processed successfully');
        
        // Build XML output
        console.log('Building XML from extracted audio data...');
        const xml = buildInvoiceXML(extractedData);

        // Success response for Audio
        return res.json({ 
          message: 'Audio document processed successfully',
          fileType: fileType,
          mimetype: mimetype,
          originalUrl: null, // No URL for audio files
          analysisImageUrl: null, // No image analysis needed
          extractedData: extractedData,
          xml: xml,
          processingSteps: {
            uploaded: true,
            converted: 'audio_to_text',
            analyzed: true,
            xmlGenerated: true
          },
          // Include transcription info for audio files
          transcriptionInfo: {
            hasTranscription: !!extractedData.originalTranscription,
            transcriptionLength: extractedData.originalTranscription ? extractedData.originalTranscription.length : 0
          }
        });

      } catch (audioError) {
        console.error('❌ Audio processing failed:', audioError.message);
        
        // Provide specific error handling for audio
        let errorMessage = 'Unable to process audio file. Please check the file format and content.';
        let errorCode = 'AUDIO_PROCESSING_FAILED';
        
        if (audioError.message.includes('file_size_exceeded')) {
          errorMessage = 'Audio file is too large. Maximum size is 25MB.';
          errorCode = 'FILE_SIZE_EXCEEDED';
        } else if (audioError.message.includes('invalid_file_format')) {
          errorMessage = 'Unsupported audio format. Please use MP3, WAV, M4A, or other supported formats.';
          errorCode = 'INVALID_FORMAT';
        } else if (audioError.message.includes('duration_exceeded')) {
          errorMessage = 'Audio file is too long. Maximum duration is 25 minutes.';
          errorCode = 'DURATION_EXCEEDED';
        } else if (audioError.message.includes('transcription')) {
          errorMessage = 'Failed to transcribe audio. Please ensure the audio is clear and contains speech.';
          errorCode = 'TRANSCRIPTION_FAILED';
        } else if (audioError.message.includes('extraction')) {
          errorMessage = 'Failed to extract invoice data from audio transcription.';
          errorCode = 'DATA_EXTRACTION_FAILED';
        }
        
        return res.status(422).json({ 
          error: 'Audio processing failed',
          message: errorMessage,
          details: audioError.message,
          errorCode: errorCode,
          fileType: fileType
        });
      }
    }

    // Handle unknown file types
    if (fileType === 'unknown') {
      return res.status(400).json({ 
        error: 'Unsupported file type',
        message: 'Only PDF, image, Excel, and audio files are supported.',
        fileType: fileType,
        supportedTypes: ['PDF', 'Images (JPG, PNG, GIF, WebP, BMP, TIFF)', 'Excel (XLSX, XLS, CSV)', 'Audio (MP3, WAV, M4A, etc.)']
      });
    }

    // For PDF and Image files, we need Cloudinary
    console.log('Testing Cloudinary connection for image/PDF processing...');
    const connectionOk = await testCloudinaryConnection();
    if (!connectionOk) {
      return res.status(500).json({ 
        error: 'Cloudinary connection failed. Please check your credentials.',
        fileType: fileType
      });
    }

    let originalUrl, analysisUrl;

    // Handle PDF files
    if (fileType === 'pdf') {
      console.log('Processing PDF file from buffer...');
      
      try {
        // Convert PDF to image using Cloudinary
        const pdfResult = await processPdfBuffer(buffer, 'invoices');
        originalUrl = pdfResult.originalUrl;
        analysisUrl = pdfResult.analysisUrl;
        
        console.log('✅ PDF processed successfully:');
        console.log('📄 Original PDF:', originalUrl);
        console.log('🖼️ Analysis image:', analysisUrl);
        
      } catch (pdfError) {
        console.error('❌ PDF processing failed:', pdfError.message);
        return res.status(422).json({ 
          error: 'PDF processing failed', 
          message: 'Unable to process PDF for analysis. Please try uploading an image (JPG/PNG) instead.',
          details: pdfError.message,
          suggestion: 'Convert your PDF to an image format and try again.',
          fileType: fileType
        });
      }
    }

    // Handle Image files
    if (fileType === 'image') {
      console.log('Processing image file from buffer...');
      
      try {
        // Upload image buffer to Cloudinary
        originalUrl = await uploadBufferToCloudinary(buffer, 'invoices/images', 'image');
        console.log('Image uploaded to Cloudinary:', originalUrl);
        
        // Use the same image for analysis (optimized)
        analysisUrl = getOptimizedImageUrl(originalUrl);
        console.log('Image optimized for analysis:', analysisUrl);
        
      } catch (imageError) {
        console.error('❌ Image processing failed:', imageError.message);
        return res.status(422).json({ 
          error: 'Image processing failed', 
          message: 'Unable to process image file. Please check the image format and quality.',
          details: imageError.message,
          fileType: fileType
        });
      }
    }

    // Ensure we have an image URL for OpenAI analysis
    if (!analysisUrl) {
      return res.status(500).json({ 
        error: 'Failed to prepare image for analysis.',
        message: 'Could not generate analysis URL for the uploaded file.',
        fileType: fileType
      });
    }

    // Analyze the image with OpenAI Vision API
    console.log('Analyzing image with OpenAI Vision API...');
    try {
      const extractedData = await analyzeDocumentWithOpenAI(analysisUrl);

      if (!extractedData) {
        return res.status(422).json({ 
          error: 'Could not extract data from document',
          message: 'The image may be unclear or not contain invoice data. Please ensure the document is clearly visible.',
          fileType: fileType
        });
      }

      // Build XML output
      console.log('Building XML from extracted data...');
      const xml = buildInvoiceXML(extractedData);

      // Success response for PDF/Image
      res.json({ 
        message: 'Document processed successfully',
        fileType: fileType,
        mimetype: mimetype,
        originalUrl: originalUrl,
        analysisImageUrl: analysisUrl,
        extractedData: extractedData,
        xml: xml,
        processingSteps: {
          uploaded: true,
          converted: fileType === 'pdf' ? true : 'not_needed',
          analyzed: true,
          xmlGenerated: true
        }
      });

    } catch (aiError) {
      console.error('❌ AI analysis failed:', aiError.message);
      return res.status(422).json({ 
        error: 'AI analysis failed',
        message: 'Failed to analyze document content with AI. Please try again or use a different file.',
        details: aiError.message,
        fileType: fileType
      });
    }

  } catch (err) {
    console.error('Upload handler error:', err);
    res.status(500).json({ 
      error: 'Server error during document processing', 
      message: 'An unexpected error occurred while processing your file.',
      details: err.message,
      step: 'unknown',
      fileType: getFileTypeFromMimetype(req.file?.mimetype || 'unknown')
    });
  }
};