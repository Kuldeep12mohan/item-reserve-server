
const express = require('express');
const Item = require('../models/Item');
const { auth, adminOnly } = require('../middleware/auth');
const router = express.Router();

// Get all items
router.get('/', async (req, res) => {
  try {
    const items = await Item.find().sort({ category: 1, name: 1 });
    res.json(items);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching items' });
  }
});

// Get item by ID
router.get('/:id', async (req, res) => {
  try {
    const item = await Item.findById(req.params.id);
    
    if (!item) {
      return res.status(404).json({ message: 'Item not found' });
    }
    
    res.json(item);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching item' });
  }
});

// Create new item (admin only)
router.post('/', auth, adminOnly, async (req, res) => {
  try {
    const { name, category, description, totalQuantity, image } = req.body;
    
    const newItem = new Item({
      name,
      category,
      description,
      totalQuantity,
      availableQuantity: totalQuantity, // Initially all items are available
      image: image || `https://picsum.photos/seed/${name.replace(/\s+/g, '')}/200`,
    });
    
    const savedItem = await newItem.save();
    res.status(201).json(savedItem);
  } catch (error) {
    res.status(500).json({ message: 'Error creating item', error: error.message });
  }
});

// Update item (admin only)
router.put('/:id', auth, adminOnly, async (req, res) => {
  try {
    const { name, category, description, totalQuantity, availableQuantity, image } = req.body;
    
    const updatedItem = await Item.findByIdAndUpdate(
      req.params.id,
      {
        name,
        category,
        description,
        totalQuantity,
        availableQuantity,
        image,
      },
      { new: true }
    );
    
    if (!updatedItem) {
      return res.status(404).json({ message: 'Item not found' });
    }
    
    res.json(updatedItem);
  } catch (error) {
    res.status(500).json({ message: 'Error updating item' });
  }
});

// Delete item (admin only)
router.delete('/:id', auth, adminOnly, async (req, res) => {
  try {
    const deletedItem = await Item.findByIdAndDelete(req.params.id);
    
    if (!deletedItem) {
      return res.status(404).json({ message: 'Item not found' });
    }
    
    res.json({ message: 'Item deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Error deleting item' });
  }
});

module.exports = router;
