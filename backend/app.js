const express = require("express");
const cors = require("cors");
const { MongoClient, ObjectId } = require("mongodb");
const multer = require("multer");
const session = require("express-session");
const upload = multer({
    storage: multer.memoryStorage()
});

const app = express();
const connectDB = require("./db");

app.use(express.json());
app.use(cors());
app.use(express.urlencoded({ extended: true }));

app.use(session({
    secret: "1234",
    resave: false,
    saveUninitialized: false
}));


const student = db.collection("student");
const placementOfficer = db.collection("placementOfficer");
const companyHR = db.collection("companyHR");






app.post("/login", async (req, res) => {

    try {

        const { username, password } = req.body;

        // Check Student
        const studentUser = await student.findOne({
            username,
            password
        });

        if (studentUser) {

            return res.json({
                success: true,
                role: "student",
                username: studentUser.username,
                message: "Student Login Successful"
            });

        }

        // Check Placement Officer
        const placementUser = await placementOfficer.findOne({
            username,
            password
        });

        if (placementUser) {

            return res.json({
                success: true,
                role: "placementOfficer",
                username: placementUser.username,
                message: "Placement Officer Login Successful"
            });

        }

        // Check Company HR
        const hrUser = await companyHR.findOne({
            username,
            password
        });

        if (hrUser) {

            return res.json({
                success: true,
                role: "companyHR",
                username: hrUser.username,
                message: "Company HR Login Successful"
            });

        }

        // Invalid Login
        res.json({
            success: false,
            message: "Invalid Username or Password"
        });

    } catch (err) {

        console.log(err);

        res.status(500).json({
            success: false,
            message: "Server Error"
        });

    }

});


app.get("/student/:id", async (req, res) => {

    const data = await student.findOne({
        _id: new ObjectId(req.params.id)
    });

    res.json(data);

});



    app.get("/placementOfficer/:id", async (req, res) => {

    const data = await placementOfficer.findOne({
        _id: new ObjectId(req.params.id)
    });

    res.json(data);

});


app.get("/companyHR/:id", async (req, res) => {

    const data = await companyHR.findOne({
        _id: new ObjectId(req.params.id)
    });

    res.json(data);

});

