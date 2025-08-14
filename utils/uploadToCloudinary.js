// src/services/cloudinaryService.js
import { v2 as cloudinary } from 'cloudinary';
import dotenv from 'dotenv';

dotenv.config();

// Cloudinary configuration
cloudinary.config({
  cloud_name: "ddtk9h9bc",
  api_key:    "311952192168776",
  api_secret: "qgVCQPuBQuYk0DvrvmKdrlAQiGc",
});

// Upload a local file to Cloudinary
export const uploadToCloudinary = async (filePath, folder = 'invoices') => {
  try {
    const result = await cloudinary.uploader.upload(filePath, {
      folder,
      resource_type: 'auto',
    });

    return result.secure_url;
  } catch (error) {
    console.error('Cloudinary Upload Error:', error.message);
    throw new Error('Upload to Cloudinary failed');
  }
};
/**
 * Test Cloudinary connection and credentials
 * @returns {boolean} - Connection status
 */
export const testCloudinaryConnection = async () => {
  try {
    console.log('Testing Cloudinary connection...');
    
    // Try to get account details (requires valid credentials)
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
 * @param {string} imageUrl - Original image URL
 * @returns {string} - Optimized image URL
 */
export const getOptimizedImageUrl = (imageUrl) => {
  // Optimize image for better OCR/analysis results
  return imageUrl.replace('/upload/', '/upload/q_auto,f_auto,w_2000,h_2000,c_limit/');
};

/**
 * Delete file from Cloudinary by public ID
 * @param {string} publicId - Cloudinary public ID
 * @returns {boolean} - Success status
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
 * Extract public ID from Cloudinary URL
 * @param {string} cloudinaryUrl - Full Cloudinary URL
 * @returns {string} - Public ID
 */
export const extractPublicId = (cloudinaryUrl) => {
  try {
    const urlParts = cloudinaryUrl.split('/');
    const uploadIndex = urlParts.findIndex(part => part === 'upload');
    
    if (uploadIndex === -1) {
      throw new Error('Invalid Cloudinary URL');
    }
    
    // Get everything after /upload/ and before file extension
    const pathAfterUpload = urlParts.slice(uploadIndex + 1).join('/');
    const publicIdWithExtension = pathAfterUpload.split('/').pop();
    const publicId = publicIdWithExtension.split('.')[0];
    
    // Include folder path if exists
    const folderPath = urlParts.slice(uploadIndex + 2, -1).join('/');
    return folderPath ? `${folderPath}/${publicId}` : publicId;
  } catch (error) {
    console.error('Error extracting public ID:', error.message);
    throw new Error('Failed to extract public ID from URL');
  }
};



