const User = require('../models/user')

exports.getAll = async (req, res) => {
    try {
        const list = await User.findAll();
        res.send(list);
    } catch (err) {
        return res.send(err);
    }
}

exports.addUser = async (req, res) => {
    try {
        // check du lieu

        const data = req.body;
        const newId = await User.create(data);
        return res.send(newId);
    } catch (err) {
        return res.send(err)
    }
}

exports.remove = async (req, res) => {
    try {
        const removed = await User.remove(req.params.id);
        if (!removed) {
            return res.status(404).send('User not found');
        }
        return res.redirect('/user');
    } catch (err) {
        return res.status(500).send(err.message);
    }
}