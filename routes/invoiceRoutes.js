// src/routes/uploadRoutes.js
import express from 'express';
import { handleUpload } from '../controllers/invoiceController.js';
import { 
  uploadMiddleware, 
  handleMulterError, 
  validateUploadedFile 
} from '../middleware/fileValidation.js';

const router = express.Router();

/**
 * POST /upload-invoice
 * Upload and process invoice (PDF or image) - NO LOCAL STORAGE NEEDED
 */
router.post('/upload-invoice', 
  // Step 1: Handle file upload with MEMORY STORAGE
  uploadMiddleware.single('file'),
  
  // Step 2: Handle multer errors
  handleMulterError,
  
  // Step 3: Additional file validation
  validateUploadedFile,
  
  // Step 4: Process the file buffer
  handleUpload
);

/**
 * GET /supported-formats
 * Return list of supported file formats
 */
router.get('/supported-formats', (req, res) => {
  res.json({
    message: 'Supported file formats for invoice processing',
    storage: 'Files are processed in memory and uploaded directly to Cloudinary - no local storage required',
    formats: {
      pdf: {
        mimeTypes: ['application/pdf'],
        extensions: ['.pdf'],
        note: 'Will be converted to image for analysis'
      },
      images: {
        mimeTypes: [
          'image/jpeg',
          'image/jpg', 
          'image/png',
          'image/gif',
          'image/webp',
          'image/bmp',
          'image/tiff'
        ],
        extensions: ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.tiff'],
        note: 'Will be optimized for analysis'
      }
    },
    limits: {
      maxFileSize: '10MB',
      maxFiles: 1
    }
  });
});

export default router;