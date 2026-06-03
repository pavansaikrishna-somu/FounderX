require('dotenv').config();

const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');
const http = require('http');
const { Server } = require('socket.io');

// Import Routes
const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const startupRoutes = require('./routes/startups');
const productRoutes = require('./routes/products');
const dashboardRoutes = require('./routes/dashboard');
const postRoutes = require('./routes/posts');
const messageRoutes = require('./routes/messages');
const notificationRoutes = require('./routes/notifications');
const orderRoutes = require('./routes/orders');
const questionRoutes = require('./routes/questionRoutes');
const searchRoutes = require('./routes/search');
const verificationRoutes = require('./routes/verification');
const investorRoutes = require('./routes/investor');
const watchlistRoutes = require('./routes/watchlist');
const uploadRoutes = require('./routes/upload');
const assistantRoutes = require('./routes/assistant');

// Import Models for Socket Logic
const User = require('./models/User');
const Message = require('./models/Message');

const app = express();
const server = http.createServer(app);

const corsOptions = {
  origin: ['http://localhost:3000', 'http://localhost:3001'],
  credentials: true,
  methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
};

const io = new Server(server, {
  cors: {
    origin: ['http://localhost:3000', 'http://localhost:3001'],
    methods: ['GET', 'POST', 'PUT', 'DELETE']
  }
});

// Make io accessible in routes
app.set('io', io);

// Socket.io Connection
io.on('connection', (socket) => {
  console.log('User connected:', socket.id);
  let currentUserId = null;

  // User joins their own room for private notifications
  socket.on('join_room', async (userId) => {
    if (userId) {
      socket.join(userId);
      currentUserId = userId;
      console.log(`User ${userId} joined room ${userId}`);
      
      // Mark user as online
      try {
        await User.findByIdAndUpdate(userId, { isOnline: true });
        io.emit('user_online', { userId }); // Broadcast to everyone (or improve to just friends)
      } catch (err) {
        console.error('Error updating online status:', err);
      }
    }
  });

  // Handle Typing
  socket.on('typing', (data) => {
    // data: { conversationId, recipientId }
    io.to(data.recipientId).emit('typing', data);
  });

  socket.on('stop_typing', (data) => {
    io.to(data.recipientId).emit('stop_typing', data);
  });

  // Handle Message Delivery
  socket.on('mark-delivered', async ({ messageIds, senderId, conversationId }) => {
    try {
      if (messageIds && messageIds.length > 0) {
        await Message.updateMany(
          { _id: { $in: messageIds }, status: 'sent' }, 
          { status: 'delivered', deliveredAt: new Date() }
        );
        
        // Notify sender
        io.to(senderId).emit('message-status-updated', {
          messageIds,
          status: 'delivered',
          conversationId
        });
      }
    } catch (err) {
      console.error('Error marking delivered:', err);
    }
  });

  // Handle Message Seen
  socket.on('mark-seen', async ({ messageIds, senderId, conversationId }) => {
    try {
      if (messageIds && messageIds.length > 0) {
        await Message.updateMany(
          { _id: { $in: messageIds }, status: { $ne: 'seen' } }, 
          { status: 'seen', seenAt: new Date(), deliveredAt: new Date() } // Ensure deliveredAt is set too if missed
        );
        
        // Notify sender
        io.to(senderId).emit('message-status-updated', {
          messageIds,
          status: 'seen',
          conversationId
        });
      }
    } catch (err) {
      console.error('Error marking seen:', err);
    }
  });

  socket.on('disconnect', async () => {
    console.log('User disconnected:', socket.id);
    if (currentUserId) {
        try {
            await User.findByIdAndUpdate(currentUserId, { 
                isOnline: false, 
                lastSeen: new Date() 
            });
            io.emit('user_offline', { userId: currentUserId, lastSeen: new Date() });
        } catch (err) {
            console.error('Error updating offline status:', err);
        }
    }
  });
});

const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors(corsOptions));
app.options('*', cors(corsOptions));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use('/public/uploads', express.static(path.join(__dirname, 'public/uploads')));

// Database Connection
mongoose.connect(process.env.MONGODB_URI, {
  useNewUrlParser: true,
  useUnifiedTopology: true,
})
.then(() => console.log('✅ MongoDB Connected'))
.catch(err => console.error('❌ MongoDB Connection Error:', err));

// Routes
app.get('/', (req, res) => {
  res.send('FounderX API is running...');
});

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/profile', userRoutes);
app.use('/api/startups', startupRoutes);
app.use('/api/products', productRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/posts', postRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/questions', questionRoutes);
app.use('/api/search', searchRoutes);
app.use('/api/verification', verificationRoutes);
app.use('/api/videos', require('./routes/videos'));
app.use('/api/investor', investorRoutes);
app.use('/api/watchlist', watchlistRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/assistant', assistantRoutes);

// Error Handling Middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ 
    success: false, 
    error: 'Server Error', 
    message: process.env.NODE_ENV === 'development' ? err.message : 'Internal Server Error' 
  });
});

server.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});
