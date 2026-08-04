const { MongoClient } = require("mongodb");

const url = "mongodb://karthikng:karthikng@ac-zbt2esd-shard-00-00.qsvcm0e.mongodb.net:27017,ac-zbt2esd-shard-00-01.qsvcm0e.mongodb.net:27017,ac-zbt2esd-shard-00-02.qsvcm0e.mongodb.net:27017/?ssl=true&replicaSet=atlas-f2a2zr-shard-0&authSource=admin&appName=Cluster0";

const client = new MongoClient(url);

async function connectDB() {

    await client.connect();

    console.log("Connected to MongoDB");

    const db = client.db("placement_management");

    const student = db.collection("student");
    const placementOfficer = db.collection("placementOfficer");
    const companyHR = db.collection("companyHR");
   

    // Insert default users (Run only once)
    await student.insertOne({
        username: "student",
        password: "1234",
        name: "Demo Student",
        usn: "4NM23IS001",
        email: "student@nmamit.in",
        department: "ISE",
        cgpa: 8.5
    });

    await placementOfficer.insertOne({
        username: "placement",
        password: "1234",
        name: "Placement Officer",
        email: "placement@nmamit.in"
    });

    await companyHR.insertOne({
        username: "hr",
        password: "1234",
        name: "Google HR",
        company: "Google",
        email: "hr@google.com"
    });

    console.log("Default users inserted");

    return {
        student,
        placementOfficer,
        companyHR,
       
    };
}

module.exports = connectDB;