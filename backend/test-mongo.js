const mongoose = require('mongoose');

async function test() {
  const uris = [
    'mongodb+srv://card-game:ZuuBTc7fCtFhzxlns@cluster0.lbwwq2x.mongodb.net/?appName=Cluster0',
    'mongodb+srv://card-game:ZuuBTc7fCtFhzxlns@cluster0.lbwwq2x.mongodb.net/test?retryWrites=true&w=majority&appName=Cluster0',
    'mongodb+srv://card-game:ZuuBTc7fCtFhzxlns@cluster0.lbwwq2x.mongodb.net/admin?retryWrites=true&w=majority&appName=Cluster0',
    'mongodb+srv://card-game:ZuuBTc7fCtFhzxlns@cluster0.lbwwq2x.mongodb.net/card-game?retryWrites=true&w=majority&appName=Cluster0'
  ];

  for (let i = 0; i < uris.length; i++) {
    try {
      console.log(`Trying URI ${i + 1}...`);
      await mongoose.connect(uris[i], { serverSelectionTimeoutMS: 5000 });
      console.log(`Success URI ${i + 1}`);
      await mongoose.disconnect();
    } catch(e) { 
      console.error(`Error ${i + 1}:`, e.message); 
    }
  }
}
test();
