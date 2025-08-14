// src/middleware/fileValidation.js
import multer from 'multer';

// Allowed file types - comprehensive list for all supported formats
const ALLOWED_MIME_TYPES = [
  // PDF files
  'application/pdf',
  
  // Image files
  'image/jpeg',
  'image/jpg', 
  'image/png',
  'image/gif',
  'image/webp',
  'image/bmp',
  'image/tiff',
  
  // Excel files
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // .xlsx
  'application/vnd.ms-excel', // .xls
  'application/msexcel',
  'application/x-msexcel',
  'application/x-ms-excel',
  'application/x-excel',
  'application/x-dos_ms_excel',
  'application/xls',
  'application/x-xls',
  
  // CSV files
  'text/csv',
  'application/csv',
  'text/x-csv',
  'application/x-csv',
  'text/comma-separated-values',
  'text/x-comma-separated-values',
  
  // Audio files
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/wave',
  'audio/x-wav',
  'audio/m4a',
  'audio/mp4',
  'audio/aac',
  'audio/ogg',
  'audio/ogg-vorbis',
  'audio/vorbis',
  'audio/webm',
  'audio/x-m4a',
  'audio/mpga',
  'application/ogg'
];

// File type categories for better organization
const FILE_TYPE_CATEGORIES = {
  pdf: ['application/pdf'],
  image: [
    'image/jpeg', 'image/jpg', 'image/png', 'image/gif', 
    'image/webp', 'image/bmp', 'image/tiff'
  ],
  excel: [
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-excel', 'application/msexcel', 'application/x-msexcel',
    'application/x-ms-excel', 'application/x-excel', 'application/x-dos_ms_excel',
    'application/xls', 'application/x-xls', 'text/csv', 'application/csv',
    'text/x-csv', 'application/x-csv', 'text/comma-separated-values',
    'text/x-comma-separated-values'
  ],
  audio: [
    'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/wave', 'audio/x-wav',
    'audio/m4a', 'audio/mp4', 'audio/aac', 'audio/ogg', 'audio/ogg-vorbis',
    'audio/vorbis', 'audio/webm', 'audio/x-m4a', 'audio/mpga', 'application/ogg'
  ]
};

// File size limits by category (in bytes)
const FILE_SIZE_LIMITS = {
  pdf: 15 * 1024 * 1024,      // 15MB for PDFs
  image: 10 * 1024 * 1024,    // 10MB for images
  excel: 15 * 1024 * 1024,    // 15MB for Excel files
  audio: 25 * 1024 * 1024,    // 25MB for audio files (OpenAI Whisper limit)
  default: 15 * 1024 * 1024   // 15MB default
};

/**
 * Get file type category from MIME type
 * @param {string} mimetype - File MIME type
 * @returns {string} - File category (pdf, image, excel, audio, unknown)
 */
const getFileTypeCategory = (mimetype) => {
  for (const [category, types] of Object.entries(FILE_TYPE_CATEGORIES)) {
    if (types.includes(mimetype)) {
      return category;
    }
  }
  return 'unknown';
};

/**
 * Get file size limit for a specific category
 * @param {string} category - File category
 * @returns {number} - Size limit in bytes
 */
const getFileSizeLimit = (category) => {
  return FILE_SIZE_LIMITS[category] || FILE_SIZE_LIMITS.default;
};

/**
 * Memory storage - files stored in memory as buffers
 */
const storage = multer.memoryStorage();

/**
 * File filter function with category-specific validation
 */
const fileFilter = (req, file, cb) => {
  const fileCategory = getFileTypeCategory(file.mimetype);
  const sizeLimit = getFileSizeLimit(fileCategory);
  
  console.log('Validating file:', {
    originalname: file.originalname,
    mimetype: file.mimetype,
    category: fileCategory,
    sizeLimit: `${(sizeLimit / (1024 * 1024)).toFixed(0)}MB`
  });

  // Check MIME type
  if (!ALLOWED_MIME_TYPES.includes(file.mimetype)) {
    console.log('❌ Invalid MIME type:', file.mimetype);
    return cb(new Error(
      `Invalid file type: ${file.mimetype}. ` +
      `Allowed types: PDF, Images (JPG, PNG, GIF, WebP, BMP, TIFF), ` +
      `Excel files (XLSX, XLS, CSV), Audio files (MP3, WAV, M4A, OGG, WEBM)`
    ), false);
  }

  // Additional validation based on file extension
  const fileExtension = file.originalname.toLowerCase().split('.').pop();
  const validExtensions = {
    pdf: ['pdf'],
    image: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'tiff', 'tif'],
    excel: ['xlsx', 'xls', 'csv'],
    audio: ['mp3', 'wav', 'm4a', 'ogg', 'webm', 'aac', 'mp4', 'mpeg', 'mpga']
  };

  let isValidExtension = false;
  for (const [category, extensions] of Object.entries(validExtensions)) {
    if (extensions.includes(fileExtension)) {
      // Check if extension matches MIME type category
      if (category === fileCategory || 
          (category === 'image' && fileExtension === 'jpg' && file.mimetype === 'image/jpeg')) {
        isValidExtension = true;
        break;
      }
    }
  }

  if (!isValidExtension) {
    console.log('❌ File extension does not match MIME type:', {
      extension: fileExtension,
      mimetype: file.mimetype,
      category: fileCategory
    });
    return cb(new Error(
      `File extension "${fileExtension}" does not match the detected file type. ` +
      `Please ensure your file is not corrupted.`
    ), false);
  }

  console.log('✅ File validation passed:', {
    category: fileCategory,
    extension: fileExtension
  });
  cb(null, true);
};

/**
 * Configured multer instance with memory storage and dynamic size limits
 */
export const uploadMiddleware = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: {
    fileSize: Math.max(...Object.values(FILE_SIZE_LIMITS)), // Use the largest limit (25MB)
    files: 1, // Only allow single file upload
    fieldSize: 1024 * 1024, // 1MB field size
    fieldNameSize: 100, // Field name size limit
    headerPairs: 2000 // Header pairs limit
  }
});

/**
 * Error handler for multer errors with category-specific messages
 */
export const handleMulterError = (error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    console.log('Multer error:', error);
    
    switch (error.code) {
      case 'LIMIT_FILE_SIZE':
        // Try to determine file category for specific size limit message
        let fileCategoryForError = 'unknown';
        let sizeLimitForError = FILE_SIZE_LIMITS.default;
        
        if (req.file?.mimetype) {
          fileCategoryForError = getFileTypeCategory(req.file.mimetype);
          sizeLimitForError = getFileSizeLimit(fileCategoryForError);
        }
        
        return res.status(400).json({
          error: 'File too large',
          message: `Maximum file size for ${fileCategoryForError} files is ${(sizeLimitForError / (1024 * 1024)).toFixed(0)}MB`,
          maxSize: `${(sizeLimitForError / (1024 * 1024)).toFixed(0)}MB`,
          category: fileCategoryForError
        });
        
      case 'LIMIT_FILE_COUNT':
        return res.status(400).json({
          error: 'Too many files',
          message: 'Only one file allowed per upload'
        });
        
      case 'LIMIT_UNEXPECTED_FILE':
        return res.status(400).json({
          error: 'Unexpected field',
          message: 'Use field name "file" for uploads'
        });
        
      case 'LIMIT_FIELD_SIZE':
        return res.status(400).json({
          error: 'Field too large',
          message: 'Field size exceeds limit'
        });
        
      default:
        return res.status(400).json({
          error: 'Upload error',
          message: error.message
        });
    }
  } else if (error) {
    console.log('File validation error:', error.message);
    return res.status(400).json({
      error: 'Invalid file',
      message: error.message
    });
  }
  
  next();
};

/**
 * Validate file after upload with category-specific checks
 */
export const validateUploadedFile = (req, res, next) => {
  if (!req.file) {
    return res.status(400).json({
      error: 'No file uploaded',
      message: 'Please select a file to upload (PDF, Image, Excel, or Audio)'
    });
  }

  const { mimetype, size, originalname, buffer } = req.file;
  const fileCategory = getFileTypeCategory(mimetype);
  const sizeLimit = getFileSizeLimit(fileCategory);
  
  console.log('Final file validation:', {
    originalname,
    mimetype,
    category: fileCategory,
    size: `${(size / 1024).toFixed(2)}KB`,
    sizeLimit: `${(sizeLimit / (1024 * 1024)).toFixed(0)}MB`,
    hasBuffer: !!buffer,
    bufferSize: buffer ? buffer.length : 0
  });

  // Double-check file type
  if (!ALLOWED_MIME_TYPES.includes(mimetype)) {
    return res.status(400).json({
      error: 'Invalid file type detected',
      message: 'Only PDF, Image, Excel, and Audio files are allowed',
      detectedType: mimetype
    });
  }

  // Check category-specific size limit
  if (size > sizeLimit) {
    return res.status(400).json({
      error: 'File too large',
      message: `File size (${(size / (1024 * 1024)).toFixed(2)}MB) exceeds the ${(sizeLimit / (1024 * 1024)).toFixed(0)}MB limit for ${fileCategory} files`,
      currentSize: `${(size / (1024 * 1024)).toFixed(2)}MB`,
      maxSize: `${(sizeLimit / (1024 * 1024)).toFixed(0)}MB`,
      category: fileCategory
    });
  }

  // Validate buffer exists and has content
  if (!buffer || buffer.length === 0) {
    return res.status(400).json({
      error: 'Empty file',
      message: 'The uploaded file appears to be empty or corrupted'
    });
  }

  // Category-specific validations
  switch (fileCategory) {
    case 'excel':
      // Basic Excel file validation - check for Excel signatures
      const excelSignatures = [
        [0x50, 0x4B], // ZIP signature (XLSX files are ZIP archives)
        [0xD0, 0xCF], // OLE signature (XLS files)
        [0xEF, 0xBB], // UTF-8 BOM (some CSV files)
      ];
      
      let isValidExcel = false;
      for (const signature of excelSignatures) {
        if (buffer.length >= signature.length) {
          const match = signature.every((byte, index) => buffer[index] === byte);
          if (match) {
            isValidExcel = true;
            break;
          }
        }
      }
      
      // For CSV files, check if it's plain text
      if (!isValidExcel && mimetype.includes('csv')) {
        try {
          const textContent = buffer.toString('utf8', 0, Math.min(1024, buffer.length));
          // Basic CSV validation - should contain printable characters and commas/semicolons
          if (/^[\x20-\x7E\r\n,;"\t]+$/.test(textContent) && /[,;]/.test(textContent)) {
            isValidExcel = true;
          }
        } catch (err) {
          console.log('CSV validation error:', err.message);
        }
      }
      
      if (!isValidExcel) {
        return res.status(400).json({
          error: 'Invalid Excel file',
          message: 'The file does not appear to be a valid Excel or CSV document'
        });
      }
      break;
      
    case 'pdf':
      // Check PDF signature
      if (buffer.length < 4 || buffer.toString('ascii', 0, 4) !== '%PDF') {
        return res.status(400).json({
          error: 'Invalid PDF file',
          message: 'The file does not appear to be a valid PDF document'
        });
      }
      break;
      
    case 'image':
      // Basic image validation - check for common image signatures
      const imageSignatures = {
        'image/jpeg': [[0xFF, 0xD8, 0xFF]],
        'image/png': [[0x89, 0x50, 0x4E, 0x47]],
        'image/gif': [[0x47, 0x49, 0x46, 0x38]],
        'image/webp': [[0x52, 0x49, 0x46, 0x46]], // RIFF header
        'image/bmp': [[0x42, 0x4D]],
        'image/tiff': [[0x49, 0x49, 0x2A, 0x00], [0x4D, 0x4D, 0x00, 0x2A]]
      };
      
      const signatures = imageSignatures[mimetype] || [];
      let isValidImage = false;
      
      for (const signature of signatures) {
        if (buffer.length >= signature.length) {
          const match = signature.every((byte, index) => buffer[index] === byte);
          if (match) {
            isValidImage = true;
            break;
          }
        }
      }
      
      if (!isValidImage) {
        return res.status(400).json({
          error: 'Invalid image file',
          message: 'The file does not appear to be a valid image document'
        });
      }
      break;
      
    case 'audio':
      // Basic audio validation - check for common audio signatures
      const audioSignatures = {
        'audio/mpeg': [[0xFF, 0xFB], [0xFF, 0xF3], [0xFF, 0xF2]], // MP3
        'audio/wav': [[0x52, 0x49, 0x46, 0x46]], // RIFF header for WAV
        'audio/ogg': [[0x4F, 0x67, 0x67, 0x53]], // OggS
        'audio/m4a': [[0x00, 0x00, 0x00]], // M4A (partial signature)
        'audio/webm': [[0x1A, 0x45, 0xDF, 0xA3]] // WebM
      };
      
      let isValidAudio = false;
      
      // Check for audio signatures
      for (const [mimeType, signatures] of Object.entries(audioSignatures)) {
        if (mimetype.includes(mimeType.split('/')[1])) {
          for (const signature of signatures) {
            if (buffer.length >= signature.length) {
              const match = signature.every((byte, index) => buffer[index] === byte);
              if (match) {
                isValidAudio = true;
                break;
              }
            }
          }
          if (isValidAudio) break;
        }
      }
      
      // For audio files, we're more lenient since formats can vary
      if (!isValidAudio) {
        console.log('Audio signature validation failed, but proceeding (audio formats can vary)');
        isValidAudio = true; // Allow audio files through even if signature doesn't match
      }
      break;
      
    default:
      console.log('Unknown file category, skipping specific validation');
      break;
  }

  // Add file category to request for easy access in controllers
  req.fileCategory = fileCategory;

  console.log('✅ Final validation passed - file is in memory as buffer:', {
    category: fileCategory,
    validated: true
  });
  next();
};

/**
 * Get allowed file types for a specific category
 * @param {string} category - File category (pdf, image, excel, audio)
 * @returns {Array} - Array of allowed MIME types for the category
 */
export const getAllowedTypesForCategory = (category) => {
  return FILE_TYPE_CATEGORIES[category] || [];
};

/**
 * Get file size limit for a category in bytes
 * @param {string} category - File category
 * @returns {number} - Size limit in bytes
 */
export const getFileSizeLimitForCategory = (category) => {
  return getFileSizeLimit(category);
};

/**
 * Get file size limit for a category in MB
 * @param {string} category - File category
 * @returns {number} - Size limit in MB
 */
export const getFileSizeLimitMBForCategory = (category) => {
  return getFileSizeLimit(category) / (1024 * 1024);
};

/**
 * Get all supported file extensions
 * @returns {Object} - Object with extensions by category
 */
export const getSupportedExtensions = () => {
  return {
    pdf: ['pdf'],
    image: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'tiff'],
    excel: ['xlsx', 'xls', 'csv'],
    audio: ['mp3', 'wav', 'm4a', 'ogg', 'webm', 'aac', 'mp4']
  };
};

/**
 * Check if a file extension is supported
 * @param {string} filename - Filename to check
 * @returns {boolean} - True if extension is supported
 */
export const isSupportedExtension = (filename) => {
  const extension = filename.toLowerCase().split('.').pop();
  const allExtensions = Object.values(getSupportedExtensions()).flat();
  return allExtensions.includes(extension);
};