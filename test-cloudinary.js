// test-cloudinary.js - Run this to test your Cloudinary credentials

import dotenv from 'dotenv';
import { testCloudinaryConnection } from './utils/uploadToCloudinary.js';

dotenv.config();

async function testCredentials() {
  console.log('=== Cloudinary Credentials Test ===');
  
  // Check environment variables
  console.log('Environment variables:');
  console.log('CLOUDINARY_CLOUD_NAME:', process.env.CLOUDINARY_CLOUD_NAME || 'NOT SET');
  console.log('CLOUDINARY_API_KEY:', process.env.CLOUDINARY_API_KEY ? `${process.env.CLOUDINARY_API_KEY.slice(0, 4)}...` : 'NOT SET');
  console.log('CLOUDINARY_API_SECRET:', process.env.CLOUDINARY_API_SECRET ? 'SET' : 'NOT SET');
  
  console.log('\n--- Testing Connection ---');
  const isConnected = await testCloudinaryConnection();
  
  if (isConnected) {
    console.log('✅ Cloudinary credentials are valid and working!');
  } else {
    console.log('❌ Cloudinary connection failed. Please check your credentials.');
    
    console.log('\n--- Troubleshooting Steps ---');
    console.log('1. Verify your credentials in the Cloudinary dashboard');
    console.log('2. Make sure your .env file has the correct values:');
    console.log('   CLOUDINARY_CLOUD_NAME=your_cloud_name');
    console.log('   CLOUDINARY_API_KEY=your_api_key');
    console.log('   CLOUDINARY_API_SECRET=your_api_secret');
    console.log('3. Restart your application after updating .env');
  }
}

testCredentials().catch(console.error);