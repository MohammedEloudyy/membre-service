const express = require('express');
const { MongoClient } = require('mongodb');

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 3002;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017';
const DB_NAME = 'bibliotheque_membres';

let db;

// Connection helper
async function connectDB() {
  try {
    const client = new MongoClient(MONGO_URI);
    await client.connect();
    db = client.db(DB_NAME);
    console.log(`[Membre-Service] Connecté à MongoDB : ${DB_NAME}`);
  } catch (err) {
    console.error('[Membre-Service] Erreur connexion MongoDB:', err);
    process.exit(1);
  }
}

// Auto-increment sequence generator
async function getNextId(sequenceName) {
  const result = await db.collection('counters').findOneAndUpdate(
    { _id: sequenceName },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: 'after' }
  );
  return result && (result.value ? result.value.seq : result.seq);
}

// Routes

// 1. GET /membres (Tous les membres)
app.get('/membres', async (req, res) => {
  try {
    const membres = await db.collection('membres').find({}).toArray();
    res.json(membres);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 2. GET /membres/:id (Un membre)
app.get('/membres/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) {
      return res.status(400).json({ error: 'ID invalide' });
    }
    const membre = await db.collection('membres').findOne({ id });
    if (!membre) {
      return res.status(404).json({ error: 'Membre non trouvé' });
    }
    res.json(membre);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3. POST /membres (Ajouter un membre)
app.post('/membres', async (req, res) => {
  try {
    const { nom, email } = req.body;
    if (!nom || !email) {
      return res.status(400).json({ error: 'Champs obligatoires manquants: nom, email' });
    }

    // Check email uniqueness
    const existing = await db.collection('membres').findOne({ email });
    if (existing) {
      return res.status(400).json({ error: 'Email déjà utilisé' });
    }

    const id = await getNextId('membre_id');
    const newMembre = {
      id,
      nom,
      email,
      actif: true
    };
    await db.collection('membres').insertOne(newMembre);
    res.status(201).json(newMembre);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 4. PUT /membres/:id (Remplacer complètement un membre)
app.put('/membres/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) {
      return res.status(400).json({ error: 'ID invalide' });
    }
    const { nom, email, actif } = req.body;
    if (!nom || !email) {
      return res.status(400).json({ error: 'Champs obligatoires manquants: nom, email' });
    }

    // Check email uniqueness, excluding current member ID
    const existing = await db.collection('membres').findOne({ email, id: { $ne: id } });
    if (existing) {
      return res.status(400).json({ error: 'Email déjà utilisé' });
    }

    const updateFields = {
      nom,
      email,
      actif: actif !== undefined ? actif : true
    };

    const result = await db.collection('membres').updateOne(
      { id },
      { $set: updateFields }
    );
    if (result.matchedCount === 0) {
      return res.status(404).json({ error: 'Membre non trouvé' });
    }
    const updatedMembre = { id, ...updateFields };
    res.json(updatedMembre);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 5. PATCH /membres/:id/statut (Changer uniquement le statut actif)
app.patch('/membres/:id/statut', async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) {
      return res.status(400).json({ error: 'ID invalide' });
    }
    const { actif } = req.body;
    if (actif === undefined) {
      return res.status(400).json({ error: 'Le champ actif est requis' });
    }
    const result = await db.collection('membres').updateOne(
      { id },
      { $set: { actif } }
    );
    if (result.matchedCount === 0) {
      return res.status(404).json({ error: 'Membre non trouvé' });
    }
    const updatedMembre = await db.collection('membres').findOne({ id });
    res.json(updatedMembre);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 6. DELETE /membres/:id (Supprimer un membre)
app.delete('/membres/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) {
      return res.status(400).json({ error: 'ID invalide' });
    }
    const result = await db.collection('membres').deleteOne({ id });
    if (result.deletedCount === 0) {
      return res.status(404).json({ error: 'Membre non trouvé' });
    }
    res.json({ message: 'Membre supprimé avec succès' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Start Server after connecting to MongoDB
connectDB().then(() => {
  app.listen(PORT, () => {
    console.log(`[Membre-Service] En écoute sur le port ${PORT}`);
  });
});
