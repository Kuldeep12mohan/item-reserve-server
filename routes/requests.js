
const express = require('express');
const mongoose = require('mongoose');
const Request = require('../models/Request');
const Item = require('../models/Item');
const { auth, adminOnly } = require('../middleware/auth');
const router = express.Router();

// Get all requests (admin gets all, students get their own)
router.get('/', auth, async (req, res) => {
  try {
    const filter = req.user.role === 'admin' ? {} : { userId: req.user._id };
    const requests = await Request.find(filter).sort({ requestDate: -1 });
    res.json(requests);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching requests' });
  }
});

// Create new request - auto approve if available, queue if not
router.post('/', auth, async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  
  try {
    const { itemId, quantity } = req.body;
    
    // Check if item exists
    const item = await Item.findById(itemId).session(session);
    
    if (!item) {
      await session.abortTransaction();
      return res.status(404).json({ message: 'Item not found' });
    }
    
    // Check if enough quantity is available
    const sufficientQuantity = item.availableQuantity >= quantity;
    
    // Create the request with appropriate status
    const newRequest = new Request({
      itemId,
      userId: req.user._id,
      userName: req.user.name,
      quantity,
      // Auto-approve if sufficient quantity, otherwise queue
      status: sufficientQuantity ? 'approved' : 'queued',
      requestDate: new Date(),
    });
    
    if (sufficientQuantity) {
      newRequest.approvalDate = new Date();
      // Update item available quantity
      item.availableQuantity -= quantity;
      await item.save({ session });
    }
    
    await newRequest.save({ session });
    
    await session.commitTransaction();
    res.status(201).json(newRequest);
  } catch (error) {
    await session.abortTransaction();
    console.error('Error creating request:', error);
    res.status(500).json({ message: 'Error creating request' });
  } finally {
    session.endSession();
  }
});

// Process queued requests when an item is returned or added
// This will be called after item returns or updates
const processQueuedRequests = async (itemId) => {
  try {
    // Find the item
    const item = await Item.findById(itemId);
    if (!item || item.availableQuantity <= 0) return;
    
    // Find all queued requests for this item, ordered by request date (oldest first)
    const queuedRequests = await Request.find({ 
      itemId: itemId, 
      status: 'queued' 
    }).sort({ requestDate: 1 });
    
    if (queuedRequests.length === 0) return;
    
    // Process requests until we run out of available quantity
    let availableQty = item.availableQuantity;
    
    for (const request of queuedRequests) {
      // Skip if we don't have enough quantity
      if (request.quantity > availableQty) continue;
      
      const session = await mongoose.startSession();
      await session.withTransaction(async () => {
        // Update request status
        request.status = 'approved';
        request.approvalDate = new Date();
        await request.save({ session });
        
        // Update item available quantity
        availableQty -= request.quantity;
        item.availableQuantity = availableQty;
        await item.save({ session });
      });
      
      if (availableQty <= 0) break;
    }
  } catch (error) {
    console.error('Error processing queued requests:', error);
  }
};

// Reject request (admin only)
router.put('/:id/reject', auth, adminOnly, async (req, res) => {
  try {
    const request = await Request.findById(req.params.id);
    
    if (!request) {
      return res.status(404).json({ message: 'Request not found' });
    }
    
    if (request.status !== 'pending' && request.status !== 'queued') {
      return res.status(400).json({ message: 'Only pending or queued requests can be rejected' });
    }
    
    // If it's an approved request, we need to update the item quantity
    if (request.status === 'approved') {
      const item = await Item.findById(request.itemId);
      if (item) {
        item.availableQuantity += request.quantity;
        await item.save();
      }
    }
    
    // Update request status
    request.status = 'rejected';
    await request.save();
    
    res.json(request);
  } catch (error) {
    res.status(500).json({ message: 'Error rejecting request' });
  }
});

// Return item
router.put('/:id/return', auth, async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  
  try {
    // Find the request
    const request = await Request.findById(req.params.id).session(session);
    
    if (!request) {
      await session.abortTransaction();
      return res.status(404).json({ message: 'Request not found' });
    }
    
    // Check if the request belongs to the current user
    if (req.user.role !== 'admin' && request.userId.toString() !== req.user._id.toString()) {
      await session.abortTransaction();
      return res.status(403).json({ message: 'You can only return your own items' });
    }
    
    if (request.status !== 'approved') {
      await session.abortTransaction();
      return res.status(400).json({ message: 'Only approved items can be returned' });
    }
    
    // Update item available quantity
    const item = await Item.findById(request.itemId).session(session);
    
    if (!item) {
      await session.abortTransaction();
      return res.status(404).json({ message: 'Item not found' });
    }
    
    item.availableQuantity += request.quantity;
    await item.save({ session });
    
    // Update request status
    request.status = 'returned';
    request.returnDate = new Date();
    await request.save({ session });
    
    await session.commitTransaction();
    
    // After transaction, process any queued requests
    await processQueuedRequests(request.itemId);
    
    res.json(request);
  } catch (error) {
    await session.abortTransaction();
    res.status(500).json({ message: 'Error returning item' });
  } finally {
    session.endSession();
  }
});

// Update item quantity (used by item update route)
router.post('/process-queue/:itemId', auth, adminOnly, async (req, res) => {
  try {
    const { itemId } = req.params;
    
    // Process queued requests
    await processQueuedRequests(itemId);
    
    res.json({ message: 'Queue processed successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Error processing queue' });
  }
});

// Get queue for a specific item
router.get('/queue/:itemId', auth, adminOnly, async (req, res) => {
  try {
    const { itemId } = req.params;
    
    // Find all queued requests for this item, ordered by request date (oldest first)
    const queuedRequests = await Request.find({ 
      itemId: itemId, 
      status: 'queued' 
    }).sort({ requestDate: 1 });
    
    res.json(queuedRequests);
  } catch (error) {
    console.error('Error fetching queue:', error);
    res.status(500).json({ message: 'Error fetching queue' });
  }
});

module.exports = router;
