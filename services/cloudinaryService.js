// src/services/cloudinaryService.js
import { v2 as cloudinary } from 'cloudinary';
import { fromPath } from 'pdf2pic';
import dotenv from 'dotenv';

dotenv.config();

// Cloudinary configuration
cloudinary.config({
  cloud_name: "ddtk9h9bc",
  api_key: "311952192168776",
  api_secret: "qgVCQPuBQuYk0DvrvmKdrlAQiGc",
});

/**
 * Upload buffer directly to Cloudinary (no local files)
 */
export const uploadBufferToCloudinary = async (buffer, folder = 'invoices', resourceType = 'auto', format = null) => {
  try {
    return new Promise((resolve, reject) => {
      const uploadOptions = {
        folder,
        resource_type: resourceType,
        quality: 'auto',
        fetch_format: 'auto',
      };

      // For PDF uploads, ensure they stay as PDFs
      if (format === 'pdf' || resourceType === 'raw') {
        uploadOptions.resource_type = 'raw';
        uploadOptions.format = 'pdf';
        delete uploadOptions.quality;
        delete uploadOptions.fetch_format;
      }

      const uploadStream = cloudinary.uploader.upload_stream(
        uploadOptions,
        (error, result) => {
          if (error) {
            console.error('Cloudinary Upload Error:', error.message);
            reject(new Error(`Upload to Cloudinary failed: ${error.message}`));
          } else {
            console.log('File uploaded to Cloudinary:', {
              public_id: result.public_id,
              secure_url: result.secure_url,
              format: result.format,
              resource_type: result.resource_type,
              bytes: result.bytes
            });
            resolve(result.secure_url);
          }
        }
      );
      
      uploadStream.end(buffer);
    });
  } catch (error) {
    console.error('Cloudinary Upload Error:', error.message);
    throw new Error(`Upload to Cloudinary failed: ${error.message}`);
  }
};

/**
 * Check if ImageMagick and Ghostscript are installed
 */
const checkSystemDependencies = async () => {
  try {
    const { exec } = await import('child_process');
    const { promisify } = await import('util');
    const execAsync = promisify(exec);

    console.log('🔍 Checking system dependencies...');

    // Check ImageMagick
    try {
      const { stdout: magickVersion } = await execAsync('magick -version');
      console.log('✅ ImageMagick found:', magickVersion.split('\n')[0]);
    } catch (err) {
      console.log('❌ ImageMagick not found or not accessible');
      return false;
    }

    // Check Ghostscript
    try {
      const { stdout: gsVersion } = await execAsync('gs -version');
      console.log('✅ Ghostscript found:', gsVersion.trim());
    } catch (err) {
      console.log('❌ Ghostscript not found or not accessible');
      return false;
    }

    return true;
  } catch (error) {
    console.error('Error checking dependencies:', error.message);
    return false;
  }
};

/**
 * Convert PDF buffer to image using Cloudinary's built-in transformation
 * This is a fallback when pdf2pic fails
 */
export const convertPdfUsingCloudinaryTransformation = async (pdfUrl) => {
  try {
    console.log('🔄 Using Cloudinary transformation as fallback...');
    
    // Extract public ID from PDF URL
    // URL format: https://res.cloudinary.com/ddtk9h9bc/raw/upload/v1754435890/invoices/pdfs/xdnenc6dv4tuzg3zlkxb.pdf
    const publicId = extractPublicIdFromUrl(pdfUrl);
    console.log('📄 Extracted public ID:', publicId);
    
    // Generate image URL using Cloudinary transformation
    // Format: https://res.cloudinary.com/ddtk9h9bc/image/upload/f_jpg,pg_1,w_2000,h_2000,q_auto/invoices/pdfs/xdnenc6dv4tuzg3zlkxb
    const baseUrl = 'https://res.cloudinary.com/ddtk9h9bc/image/upload/';
    const transformation = 'f_jpg,pg_1,w_2000,h_2000,q_auto/';
    const imageUrl = `${baseUrl}${transformation}${publicId}`;
    
    console.log('📷 Generated image URL:', imageUrl);
    
    // Test if the URL is accessible by making a simple fetch request
    try {
      const response = await fetch(imageUrl, { method: 'HEAD' });
      if (!response.ok) {
        throw new Error(`Image URL not accessible: ${response.status} ${response.statusText}`);
      }
      console.log('✅ Image URL is accessible');
    } catch (fetchError) {
      console.error('❌ Generated image URL is not accessible:', fetchError.message);
      throw new Error(`Generated image URL is not accessible: ${fetchError.message}`);
    }
    
    return imageUrl;
  } catch (error) {
    console.error('Cloudinary transformation error:', error.message);
    throw new Error(`Failed to convert PDF using Cloudinary: ${error.message}`);
  }
};

/**
 * Extract public ID from Cloudinary URL
 */
const extractPublicIdFromUrl = (url) => {
  try {
    console.log('🔍 Extracting public ID from URL:', url);
    
    // URL format: https://res.cloudinary.com/ddtk9h9bc/raw/upload/v1754435890/invoices/pdfs/xdnenc6dv4tuzg3zlkxb.pdf
    const parts = url.split('/');
    console.log('🔗 URL parts:', parts);
    
    const uploadIndex = parts.findIndex(part => part === 'upload');
    if (uploadIndex === -1) throw new Error('Invalid Cloudinary URL - no upload segment found');
    
    // Get everything after the version number (skip 'upload' and version like 'v1754435890')
    const pathAfterVersion = parts.slice(uploadIndex + 2); // ['invoices', 'pdfs', 'xdnenc6dv4tuzg3zlkxb.pdf']
    console.log('📁 Path after version:', pathAfterVersion);
    
    // Join path and remove .pdf extension
    const fullPath = pathAfterVersion.join('/'); // 'invoices/pdfs/xdnenc6dv4tuzg3zlkxb.pdf'
    const publicId = fullPath.replace(/\.pdf$/, ''); // 'invoices/pdfs/xdnenc6dv4tuzg3zlkxb'
    
    console.log('🆔 Final public ID:', publicId);
    return publicId;
  } catch (error) {
    console.error('❌ Error extracting public ID:', error.message);
    throw new Error(`Failed to extract public ID: ${error.message}`);
  }
};

/**
 * Convert PDF buffer to image with multiple fallback options
 */
export const convertPdfBufferToImageAndUpload = async (pdfBuffer, folder = 'invoices', page = 1) => {
  let tempFilePath = null;
  
  try {
    console.log(`🔄 Converting PDF buffer to image - Page ${page}...`);
    console.log('📊 PDF buffer size:', pdfBuffer.length);
    
    // Check system dependencies first
    const depsOk = await checkSystemDependencies();
    if (!depsOk) {
      throw new Error('Missing system dependencies - will use Cloudinary fallback');
    }
    
    // Create a temporary file from buffer
    const fs = await import('fs');
    const path = await import('path');
    const os = await import('os');
    
    const tempDir = os.tmpdir();
    const tempFileName = `temp_pdf_${Date.now()}_${Math.random().toString(36).substr(2, 9)}.pdf`;
    tempFilePath = path.join(tempDir, tempFileName);
    
    // Write buffer to temporary file
    fs.writeFileSync(tempFilePath, pdfBuffer);
    console.log('📄 Temporary PDF file created:', tempFilePath);
    
    // Verify file was written correctly
    const stats = fs.statSync(tempFilePath);
    console.log('📏 Temp file size:', stats.size, 'bytes');
    
    if (stats.size !== pdfBuffer.length) {
      throw new Error('Temp file size mismatch');
    }
    
    // Configure pdf2pic with more options
    const convert = fromPath(tempFilePath, {
      density: 200,           // Lower density for stability
      saveFilename: "converted",
      savePath: os.tmpdir(),  // Use system temp directory
      format: "jpeg",
      width: 1600,           // Smaller size for stability
      height: 1600
    });

    console.log('🔧 pdf2pic configured, starting conversion...');

    // Convert specific page with timeout
    const conversionPromise = convert(page, { responseType: "base64" });
    const timeoutPromise = new Promise((_, reject) => 
      setTimeout(() => reject(new Error('PDF conversion timeout')), 30000)
    );
    
    const result = await Promise.race([conversionPromise, timeoutPromise]);
    
    if (!result || !result.base64) {
      throw new Error('PDF conversion failed - no base64 output');
    }

    console.log('✅ PDF converted successfully, base64 length:', result.base64.length);

    // Convert base64 to buffer
    const imageBuffer = Buffer.from(result.base64, 'base64');
    console.log('📷 Image buffer size:', imageBuffer.length);

    // Upload converted image buffer to Cloudinary
    const imageUrl = await uploadBufferToCloudinary(
      imageBuffer, 
      `${folder}/converted`, 
      'image'
    );

    console.log('☁️ Converted image uploaded to Cloudinary:', imageUrl);
    return imageUrl;

  } catch (error) {
    console.error('❌ pdf2pic conversion failed:', error.message);
    
    // If we have a PDF URL already uploaded, try Cloudinary transformation
    console.log('🔄 Attempting Cloudinary transformation fallback...');
    throw error; // Let the controller handle the fallback
    
  } finally {
    // Clean up temporary file
    if (tempFilePath) {
      try {
        const fs = await import('fs');
        if (fs.existsSync(tempFilePath)) {
          fs.unlinkSync(tempFilePath);
          console.log('🧹 Temporary PDF file cleaned up');
        }
      } catch (cleanupError) {
        console.warn('⚠️ Could not clean up temporary file:', cleanupError.message);
      }
    }
  }
};

/**
 * Test Cloudinary connection and credentials
 */
export const testCloudinaryConnection = async () => {
  try {
    console.log('Testing Cloudinary connection...');
    
    const result = await cloudinary.api.ping();
    console.log('Cloudinary connection successful:', result);
    return true;
  } catch (error) {
    console.error('Cloudinary connection failed:', {
      message: error.message,
      http_code: error.http_code,
      error: error.error
    });
    return false;
  }
};

/**
 * Get optimized image URL for analysis
 */
export const getOptimizedImageUrl = (imageUrl) => {
  return imageUrl.replace('/upload/', '/upload/q_auto,f_auto,w_2000,h_2000,c_limit/');
};

/**
 * Delete file from Cloudinary by public ID
 */
export const deleteFromCloudinary = async (publicId) => {
  try {
    const result = await cloudinary.uploader.destroy(publicId);
    console.log('File deleted from Cloudinary:', { public_id: publicId, result: result.result });
    return result.result === 'ok';
  } catch (error) {
    console.error('Cloudinary Delete Error:', error.message);
    throw new Error(`Delete from Cloudinary failed: ${error.message}`);
  }
};

/**
 * Upload PDF directly as image resource type for transformation
 * This allows Cloudinary to convert PDF to image on-the-fly
 */
export const uploadPdfForTransformation = async (buffer, folder = 'invoices') => {
  try {
    console.log('📤 Uploading PDF as image resource type for transformation...');
    
    return new Promise((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          folder: `${folder}/pdf-images`,
          resource_type: 'image', // Upload as image so we can transform it
          format: 'pdf',          // But keep PDF format
          pages: true,            // Enable page transformation
        },
        (error, result) => {
          if (error) {
            console.error('❌ PDF upload for transformation failed:', error.message);
            reject(new Error(`PDF upload failed: ${error.message}`));
          } else {
            console.log('✅ PDF uploaded for transformation:', {
              public_id: result.public_id,
              secure_url: result.secure_url,
              pages: result.pages
            });
            
            // Generate image URL for first page
            const imageUrl = result.secure_url.replace('/upload/', '/upload/f_jpg,pg_1,w_2000,h_2000,q_auto/');
            console.log('🖼️ Generated image URL:', imageUrl);
            
            resolve({
              pdfUrl: result.secure_url,
              imageUrl: imageUrl,
              pages: result.pages
            });
          }
        }
      );
      
      uploadStream.end(buffer);
    });
  } catch (error) {
    console.error('❌ Upload PDF for transformation error:', error.message);
    throw new Error(`Failed to upload PDF for transformation: ${error.message}`);
  }
};

/**
 * Simplified PDF processing function
 */
export const processPdfBuffer = async (buffer, folder = 'invoices') => {
  try {
    console.log('🔄 Processing PDF buffer...');
    
    // Try the simple upload-and-transform approach first
    const result = await uploadPdfForTransformation(buffer, folder);
    
    // Test if the generated image URL works
    try {
      const response = await fetch(result.imageUrl, { method: 'HEAD' });
      if (response.ok) {
        console.log('✅ Generated image URL is accessible');
        return {
          originalUrl: result.pdfUrl,
          analysisUrl: result.imageUrl
        };
      } else {
        throw new Error(`Image URL returned ${response.status}`);
      }
    } catch (testError) {
      console.log('❌ Generated image URL test failed:', testError.message);
      throw new Error('PDF transformation test failed');
    }
    
  } catch (error) {
    console.error('❌ PDF processing failed:', error.message);
    throw error;
  }
};