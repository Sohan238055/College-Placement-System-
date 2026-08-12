const express = require("express");
const cors = require("cors");
const multer = require("multer");
const session = require("express-session");
const { MongoClient, ObjectId } = require("mongodb");
const { PDFParse } = require("pdf-parse");

const app = express();

const url = "mongodb://karthikng:karthikng@ac-zbt2esd-shard-00-00.qsvcm0e.mongodb.net:27017,ac-zbt2esd-shard-00-01.qsvcm0e.mongodb.net:27017,ac-zbt2esd-shard-00-02.qsvcm0e.mongodb.net:27017/?ssl=true&replicaSet=atlas-f2a2zr-shard-0&authSource=admin&appName=Cluster0";

app.use(cors({
    origin: true,
    credentials: true
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(
    session({
        secret: "placementportal",
        resave: false,
        saveUninitialized: false,
        cookie: {
            secure: false,
            httpOnly: true,
            maxAge: 24 * 60 * 60 * 1000
        }
    })
);

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 10 * 1024 * 1024
    }
});

const client = new MongoClient(url);

let db;
let users;
let students;
let companies;
let drives;
let applications;
let announcements;
let interviewSlots;

function calculateATS(resumeText, jobDescription) {
    const resume = (resumeText || "").toLowerCase();
    const job = (jobDescription || "").toLowerCase();

    const skills = [
        "c++",
        "java",
        "python",
        "javascript",
        "react",
        "node.js",
        "node",
        "mongodb",
        "mysql",
        "sql",
        "html",
        "css",
        "git",
        "github",
        "express",
        "flask",
        "machine learning",
        "data analytics",
        "data science",
        "docker",
        "aws",
        "azure",
        "pandas",
        "numpy",
        "ejs"
    ];

    const resumeSkills = [];

    for (const skill of skills) {
        if (resume.includes(skill)) {
            resumeSkills.push(skill);
        }
    }

    const requiredSkills = [];

    for (const skill of skills) {
        if (job.includes(skill)) {
            requiredSkills.push(skill);
        }
    }

    const matchedSkills = [];
    const missingSkills = [];

    for (const skill of requiredSkills) {
        if (resumeSkills.includes(skill)) {
            matchedSkills.push(skill);
        } else {
            missingSkills.push(skill);
        }
    }

    let score = 0;

    if (requiredSkills.length > 0) {
        score = Math.round(
            (matchedSkills.length / requiredSkills.length) * 100
        );
    }

    let result;

    if (score >= 80) {
        result = "Excellent Match";
    } else if (score >= 60) {
        result = "Good Match";
    } else if (score >= 40) {
        result = "Average Match";
    } else {
        result = "Low Match";
    }

    return {
        score,
        result,
        resumeSkills,
        requiredSkills,
        matchedSkills,
        missingSkills
    };
}

function getId(id) {
    try {
        return new ObjectId(id);
    } catch {
        return null;
    }
}

function requireAdmin(req, res, next) {
    if (!req.session.admin) {
        return res.status(401).json({
            success: false,
            message: "Admin login required"
        });
    }

    next();
}

function requireStudent(req, res, next) {
    if (!req.session.student) {
        return res.status(401).json({
            success: false,
            message: "Student login required"
        });
    }

    next();
}

function requireHR(req, res, next) {
    if (!req.session.hr) {
        return res.status(401).json({
            success: false,
            message: "HR login required"
        });
    }

    next();
}

function convertBinaryToBuffer(data) {
    if (!data) {
        return null;
    }

    if (Buffer.isBuffer(data)) {
        return data;
    }

    if (data.buffer) {
        return Buffer.from(data.buffer);
    }

    if (data.$binary && data.$binary.base64) {
        return Buffer.from(
            data.$binary.base64,
            "base64"
        );
    }

    try {
        return Buffer.from(data);
    } catch {
        return null;
    }
}

async function main() {
    await client.connect();

    console.log("MongoDB Connected");

    db = client.db("college");

    users = db.collection("users");
    students = db.collection("students");
    companies = db.collection("companies");
    drives = db.collection("drives");
    applications = db.collection("applications");
    announcements = db.collection("announcements");
    interviewSlots = db.collection("interviewSlots");

    app.get("/", (req, res) => {
        res.json({
            success: true,
            message: "Placement Portal REST API is running"
        });
    });

    app.get("/api", (req, res) => {
        res.json({
            success: true,
            message: "Placement Portal API",
            version: "1.0"
        });
    });

    app.post("/api/register", async (req, res) => {
        try {
            const {
                name,
                email,
                password
            } = req.body;

            if (!name || !email || !password) {
                return res.status(400).json({
                    success: false,
                    message: "Name, email and password are required"
                });
            }

            const existing = await users.findOne({
                email
            });

            if (existing) {
                return res.status(409).json({
                    success: false,
                    message: "User already exists"
                });
            }

            await users.insertOne({
                name,
                email,
                password,
                role: "admin",
                createdAt: new Date()
            });

            res.status(201).json({
                success: true,
                message: "Admin registered successfully"
            });

        } catch (error) {
            console.error(error);

            res.status(500).json({
                success: false,
                message: "Registration failed"
            });
        }
    });

    app.post("/api/login", async (req, res) => {
        try {
            const {
                email,
                password
            } = req.body;

            const admin = await users.findOne({
                email,
                password
            });

            if (admin) {
                req.session.admin = admin.email;

                return res.json({
                    success: true,
                    role: "admin",
                    user: {
                        name: admin.name,
                        email: admin.email,
                        role: admin.role
                    }
                });
            }

            const student = await students.findOne({
                email,
                usn: String(password).toUpperCase()
            });

            if (student) {
                req.session.student = student.usn;

                return res.json({
                    success: true,
                    role: "student",
                    user: {
                        usn: student.usn,
                        fullname: student.fullname,
                        email: student.email,
                        branch: student.branch
                    }
                });
            }

            const hr = await companies.findOne({
                email
            });

            if (hr && password === "company123") {
                req.session.hr = hr.company;

                return res.json({
                    success: true,
                    role: "hr",
                    user: {
                        company: hr.company,
                        email: hr.email,
                        role: hr.role
                    }
                });
            }

            res.status(401).json({
                success: false,
                message: "Invalid email or password"
            });

        } catch (error) {
            console.error(error);

            res.status(500).json({
                success: false,
                message: "Login failed"
            });
        }
    });

    app.post("/api/logout", (req, res) => {
        req.session.destroy(() => {
            res.json({
                success: true,
                message: "Logged out successfully"
            });
        });
    });

    app.get("/api/me", (req, res) => {
        if (req.session.admin) {
            return res.json({
                success: true,
                role: "admin",
                email: req.session.admin
            });
        }

        if (req.session.student) {
            return res.json({
                success: true,
                role: "student",
                usn: req.session.student
            });
        }

        if (req.session.hr) {
            return res.json({
                success: true,
                role: "hr",
                company: req.session.hr
            });
        }

        res.status(401).json({
            success: false,
            message: "Not logged in"
        });
    });

    app.get("/api/admin/dashboard", requireAdmin, async (req, res) => {
        try {
            const totalStudents = await students.countDocuments();
            const totalCompanies = await companies.countDocuments();
            const totalDrives = await drives.countDocuments();
            const totalApplications = await applications.countDocuments();

            const selectedStudents =
                await applications.countDocuments({
                    status: "Selected"
                });

            res.json({
                success: true,
                data: {
                    totalStudents,
                    totalCompanies,
                    totalDrives,
                    totalApplications,
                    selectedStudents
                }
            });

        } catch (error) {
            res.status(500).json({
                success: false,
                message: "Dashboard error"
            });
        }
    });

    app.get("/api/students", requireAdmin, async (req, res) => {
        try {
            const data = await students.find(
                {},
                {
                    projection: {
                        photo: 0,
                        resume: 0
                    }
                }
            ).toArray();

            res.json({
                success: true,
                data
            });

        } catch (error) {
            res.status(500).json({
                success: false,
                message: "Unable to fetch students"
            });
        }
    });

    app.get("/api/students/search", async (req, res) => {
        try {
            const keyword = req.query.keyword || "";

            const data = await students.find(
                {
                    fullname: {
                        $regex: keyword,
                        $options: "i"
                    }
                },
                {
                    projection: {
                        photo: 0,
                        resume: 0
                    }
                }
            ).toArray();

            res.json({
                success: true,
                data
            });

        } catch (error) {
            res.status(500).json({
                success: false,
                message: "Search failed"
            });
        }
    });

    app.get("/api/students/:usn", async (req, res) => {
        try {
            const student = await students.findOne(
                {
                    usn: req.params.usn.toUpperCase()
                },
                {
                    projection: {
                        photo: 0,
                        resume: 0
                    }
                }
            );

            if (!student) {
                return res.status(404).json({
                    success: false,
                    message: "Student not found"
                });
            }

            res.json({
                success: true,
                data: student
            });

        } catch (error) {
            res.status(500).json({
                success: false,
                message: "Unable to fetch student"
            });
        }
    });

    app.post(
        "/api/students",
        requireAdmin,
        upload.single("photo"),
        async (req, res) => {
            try {
                const {
                    usn,
                    fullname,
                    email,
                    branch,
                    sem,
                    cgpa
                } = req.body;

                if (!usn || !fullname || !email) {
                    return res.status(400).json({
                        success: false,
                        message: "USN, fullname and email are required"
                    });
                }

                const upperUSN = usn.toUpperCase();

                const existing = await students.findOne({
                    usn: upperUSN
                });

                if (existing) {
                    return res.status(409).json({
                        success: false,
                        message: "Student already exists"
                    });
                }

                await students.insertOne({
                    usn: upperUSN,
                    fullname,
                    email,
                    branch,
                    sem: Number(sem),
                    cgpa: Number(cgpa),
                    photo: req.file
                        ? req.file.buffer
                        : null,
                    contentType: req.file
                        ? req.file.mimetype
                        : null,
                    resume: null,
                    resumeName: null,
                    resumeContentType: null,
                    results: [],
                    createdAt: new Date()
                });

                res.status(201).json({
                    success: true,
                    message: "Student added successfully"
                });

            } catch (error) {
                console.error(error);

                res.status(500).json({
                    success: false,
                    message: "Unable to add student"
                });
            }
        }
    );

    app.put(
        "/api/students/:usn",
        requireAdmin,
        upload.single("photo"),
        async (req, res) => {
            try {
                const data = {
                    fullname: req.body.fullname,
                    email: req.body.email,
                    branch: req.body.branch,
                    sem: Number(req.body.sem),
                    cgpa: Number(req.body.cgpa)
                };

                if (req.file) {
                    data.photo = req.file.buffer;
                    data.contentType = req.file.mimetype;
                }

                const result = await students.updateOne(
                    {
                        usn: req.params.usn.toUpperCase()
                    },
                    {
                        $set: data
                    }
                );

                if (!result.matchedCount) {
                    return res.status(404).json({
                        success: false,
                        message: "Student not found"
                    });
                }

                res.json({
                    success: true,
                    message: "Student updated successfully"
                });

            } catch (error) {
                res.status(500).json({
                    success: false,
                    message: "Unable to update student"
                });
            }
        }
    );

    app.delete(
        "/api/students/:usn",
        requireAdmin,
        async (req, res) => {
            try {
                const result = await students.deleteOne({
                    usn: req.params.usn.toUpperCase()
                });

                if (!result.deletedCount) {
                    return res.status(404).json({
                        success: false,
                        message: "Student not found"
                    });
                }

                res.json({
                    success: true,
                    message: "Student deleted successfully"
                });

            } catch (error) {
                res.status(500).json({
                    success: false,
                    message: "Unable to delete student"
                });
            }
        }
    );

    app.get("/api/students/:usn/photo", async (req, res) => {
        try {
            const student = await students.findOne({
                usn: req.params.usn.toUpperCase()
            });

            if (!student || !student.photo) {
                return res.status(404).send("Photo not found");
            }

            const buffer = convertBinaryToBuffer(
                student.photo
            );

            if (!buffer) {
                return res.status(404).send("Invalid photo");
            }

            res.set(
                "Content-Type",
                student.contentType || "image/jpeg"
            );

            res.send(buffer);

        } catch (error) {
            res.status(500).send("Unable to load photo");
        }
    });

    app.post(
        "/api/students/resume",
        requireStudent,
        upload.single("resume"),
        async (req, res) => {
            try {
                if (!req.file) {
                    return res.status(400).json({
                        success: false,
                        message: "Please select a resume"
                    });
                }

                if (req.file.mimetype !== "application/pdf") {
                    return res.status(400).json({
                        success: false,
                        message: "Only PDF resumes are allowed"
                    });
                }

                await students.updateOne(
                    {
                        usn: req.session.student
                    },
                    {
                        $set: {
                            resume: req.file.buffer,
                            resumeName: req.file.originalname,
                            resumeContentType:
                                req.file.mimetype
                        }
                    }
                );

                res.json({
                    success: true,
                    message: "Resume uploaded successfully"
                });

            } catch (error) {
                res.status(500).json({
                    success: false,
                    message: "Resume upload failed"
                });
            }
        }
    );

    app.get(
        "/api/students/:usn/resume",
        async (req, res) => {
            try {
                const student = await students.findOne({
                    usn: req.params.usn.toUpperCase()
                });

                if (!student || !student.resume) {
                    return res.status(404).send(
                        "Resume not found"
                    );
                }

                const buffer = convertBinaryToBuffer(
                    student.resume
                );

                if (!buffer) {
                    return res.status(500).send(
                        "Invalid resume"
                    );
                }

                res.setHeader(
                    "Content-Type",
                    student.resumeContentType ||
                    "application/pdf"
                );

                res.setHeader(
                    "Content-Disposition",
                    `inline; filename="${student.resumeName || "resume.pdf"}"`
                );

                res.send(buffer);

            } catch (error) {
                res.status(500).send(
                    "Unable to load resume"
                );
            }
        }
    );

    app.get(
        "/api/student/dashboard",
        requireStudent,
        async (req, res) => {
            try {
                const student = await students.findOne(
                    {
                        usn: req.session.student
                    },
                    {
                        projection: {
                            photo: 0,
                            resume: 0
                        }
                    }
                );

                const drivesList =
                    await drives.find().toArray();

                const myApplications =
                    await applications.find({
                        usn: req.session.student
                    }).toArray();

                const news =
                    await announcements.find()
                    .sort({
                        date: -1
                    })
                    .toArray();

                res.json({
                    success: true,
                    data: {
                        student,
                        drives: drivesList,
                        applications: myApplications,
                        announcements: news
                    }
                });

            } catch (error) {
                res.status(500).json({
                    success: false,
                    message: "Unable to load dashboard"
                });
            }
        }
    );

    app.post(
        "/api/students/:usn/results",
        requireAdmin,
        async (req, res) => {
            try {
                const result = {
                    sem: Number(req.body.semester),

                    subjects: [
                        {
                            subject: req.body.sub1,
                            marks: Number(req.body.mark1)
                        },
                        {
                            subject: req.body.sub2,
                            marks: Number(req.body.mark2)
                        },
                        {
                            subject: req.body.sub3,
                            marks: Number(req.body.mark3)
                        },
                        {
                            subject: req.body.sub4,
                            marks: Number(req.body.mark4)
                        },
                        {
                            subject: req.body.sub5,
                            marks: Number(req.body.mark5)
                        },
                        {
                            subject: req.body.sub6,
                            marks: Number(req.body.mark6)
                        }
                    ],

                    percentage: Number(
                        req.body.percentage
                    ),

                    cgpa: Number(
                        req.body.cgpa
                    ),

                    published: true,

                    publishedAt: new Date()
                };

                const update =
                    await students.updateOne(
                        {
                            usn: req.params.usn.toUpperCase()
                        },
                        {
                            $push: {
                                results: result
                            }
                        }
                    );

                if (!update.matchedCount) {
                    return res.status(404).json({
                        success: false,
                        message: "Student not found"
                    });
                }

                res.json({
                    success: true,
                    message: "Result added successfully"
                });

            } catch (error) {
                res.status(500).json({
                    success: false,
                    message: "Unable to add result"
                });
            }
        }
    );

    app.get(
        "/api/student/results",
        requireStudent,
        async (req, res) => {
            try {
                const student =
                    await students.findOne({
                        usn: req.session.student
                    });

                res.json({
                    success: true,
                    data: student
                        ? student.results || []
                        : []
                });

            } catch (error) {
                res.status(500).json({
                    success: false,
                    message: "Unable to fetch results"
                });
            }
        }
    );

    app.get("/api/companies", async (req, res) => {
        try {
            const data = await companies.find(
                {},
                {
                    projection: {
                        logo: 0,
                        password: 0
                    }
                }
            ).toArray();

            res.json({
                success: true,
                data
            });

        } catch (error) {
            res.status(500).json({
                success: false,
                message: "Unable to fetch companies"
            });
        }
    });

    app.post(
        "/api/companies",
        requireAdmin,
        upload.single("logo"),
        async (req, res) => {
            try {
                await companies.insertOne({
                    company: req.body.company,
                    email: req.body.email,
                    password: "company123",
                    role: req.body.role,
                    package: req.body.package,
                    mincgpa: Number(req.body.mincgpa),
                    deadline: req.body.deadline,
                    description: req.body.description,
                    logo: req.file
                        ? req.file.buffer
                        : null,
                    logoContentType: req.file
                        ? req.file.mimetype
                        : null,
                    createdAt: new Date()
                });

                res.status(201).json({
                    success: true,
                    message: "Company added successfully"
                });

            } catch (error) {
                res.status(500).json({
                    success: false,
                    message: "Unable to add company"
                });
            }
        }
    );

    app.put(
        "/api/companies/:id",
        requireAdmin,
        async (req, res) => {
            try {
                const id = getId(req.params.id);

                if (!id) {
                    return res.status(400).json({
                        success: false,
                        message: "Invalid company ID"
                    });
                }

                const update = {
                    company: req.body.company,
                    email: req.body.email,
                    role: req.body.role,
                    package: req.body.package,
                    mincgpa: Number(req.body.mincgpa),
                    deadline: req.body.deadline,
                    description: req.body.description
                };

                const result =
                    await companies.updateOne(
                        {
                            _id: id
                        },
                        {
                            $set: update
                        }
                    );

                if (!result.matchedCount) {
                    return res.status(404).json({
                        success: false,
                        message: "Company not found"
                    });
                }

                res.json({
                    success: true,
                    message: "Company updated successfully"
                });

            } catch (error) {
                res.status(500).json({
                    success: false,
                    message: "Unable to update company"
                });
            }
        }
    );

    app.delete(
        "/api/companies/:id",
        requireAdmin,
        async (req, res) => {
            try {
                const id = getId(req.params.id);

                if (!id) {
                    return res.status(400).json({
                        success: false,
                        message: "Invalid company ID"
                    });
                }

                const result =
                    await companies.deleteOne({
                        _id: id
                    });

                if (!result.deletedCount) {
                    return res.status(404).json({
                        success: false,
                        message: "Company not found"
                    });
                }

                res.json({
                    success: true,
                    message: "Company deleted successfully"
                });

            } catch (error) {
                res.status(500).json({
                    success: false,
                    message: "Unable to delete company"
                });
            }
        }
    );

    app.get(
        "/api/companies/:id/logo",
        async (req, res) => {
            try {
                const id = getId(req.params.id);

                if (!id) {
                    return res.status(400).send(
                        "Invalid company ID"
                    );
                }

                const company =
                    await companies.findOne({
                        _id: id
                    });

                if (!company || !company.logo) {
                    return res.status(404).send(
                        "Logo not found"
                    );
                }

                const buffer =
                    convertBinaryToBuffer(
                        company.logo
                    );

                res.set(
                    "Content-Type",
                    company.logoContentType ||
                    "image/png"
                );

                res.send(buffer);

            } catch (error) {
                res.status(500).send(
                    "Unable to load logo"
                );
            }
        }
    );

    app.get("/api/drives", async (req, res) => {
        try {
            const data = await drives.find()
                .sort({
                    deadline: 1
                })
                .toArray();

            res.json({
                success: true,
                data
            });

        } catch (error) {
            res.status(500).json({
                success: false,
                message: "Unable to fetch drives"
            });
        }
    });

    app.get(
        "/api/drives/:id",
        async (req, res) => {
            try {
                const id = getId(req.params.id);

                if (!id) {
                    return res.status(400).json({
                        success: false,
                        message: "Invalid drive ID"
                    });
                }

                const drive =
                    await drives.findOne({
                        _id: id
                    });

                if (!drive) {
                    return res.status(404).json({
                        success: false,
                        message: "Drive not found"
                    });
                }

                res.json({
                    success: true,
                    data: drive
                });

            } catch (error) {
                res.status(500).json({
                    success: false,
                    message: "Unable to fetch drive"
                });
            }
        }
    );

    app.post(
        "/api/drives",
        requireAdmin,
        async (req, res) => {
            try {
                await drives.insertOne({
                    company: req.body.company,
                    role: req.body.role,
                    mincgpa: Number(
                        req.body.mincgpa
                    ),
                    interviewDate:
                        req.body.interviewDate,
                    deadline:
                        req.body.deadline,
                    package:
                        req.body.package,
                    description:
                        req.body.description,
                    createdAt: new Date()
                });

                res.status(201).json({
                    success: true,
                    message: "Placement drive added successfully"
                });

            } catch (error) {
                res.status(500).json({
                    success: false,
                    message: "Unable to add drive"
                });
            }
        }
    );

    app.put(
        "/api/drives/:id",
        requireAdmin,
        async (req, res) => {
            try {
                const id = getId(req.params.id);

                if (!id) {
                    return res.status(400).json({
                        success: false,
                        message: "Invalid drive ID"
                    });
                }

                const result =
                    await drives.updateOne(
                        {
                            _id: id
                        },
                        {
                            $set: {
                                company:
                                    req.body.company,
                                role:
                                    req.body.role,
                                mincgpa:
                                    Number(
                                        req.body.mincgpa
                                    ),
                                interviewDate:
                                    req.body.interviewDate,
                                deadline:
                                    req.body.deadline,
                                package:
                                    req.body.package,
                                description:
                                    req.body.description
                            }
                        }
                    );

                if (!result.matchedCount) {
                    return res.status(404).json({
                        success: false,
                        message: "Drive not found"
                    });
                }

                res.json({
                    success: true,
                    message: "Drive updated successfully"
                });

            } catch (error) {
                res.status(500).json({
                    success: false,
                    message: "Unable to update drive"
                });
            }
        }
    );

    app.delete(
        "/api/drives/:id",
        requireAdmin,
        async (req, res) => {
            try {
                const id = getId(req.params.id);

                if (!id) {
                    return res.status(400).json({
                        success: false,
                        message: "Invalid drive ID"
                    });
                }

                const result =
                    await drives.deleteOne({
                        _id: id
                    });

                if (!result.deletedCount) {
                    return res.status(404).json({
                        success: false,
                        message: "Drive not found"
                    });
                }

                res.json({
                    success: true,
                    message: "Drive deleted successfully"
                });

            } catch (error) {
                res.status(500).json({
                    success: false,
                    message: "Unable to delete drive"
                });
            }
        }
    );

    app.post(
        "/api/drives/:id/apply",
        requireStudent,
        async (req, res) => {
            try {
                const driveId =
                    getId(req.params.id);

                if (!driveId) {
                    return res.status(400).json({
                        success: false,
                        message: "Invalid drive ID"
                    });
                }

                const student =
                    await students.findOne({
                        usn: req.session.student
                    });

                const drive =
                    await drives.findOne({
                        _id: driveId
                    });

                if (!student) {
                    return res.status(404).json({
                        success: false,
                        message: "Student not found"
                    });
                }

                if (!drive) {
                    return res.status(404).json({
                        success: false,
                        message: "Drive not found"
                    });
                }

                if (
                    Number(student.cgpa) <
                    Number(drive.mincgpa)
                ) {
                    return res.status(400).json({
                        success: false,
                        message: "You are not eligible for this drive"
                    });
                }

                const existing =
                    await applications.findOne({
                        usn: student.usn,
                        driveId: drive._id
                    });

                if (existing) {
                    return res.status(409).json({
                        success: false,
                        message: "Already applied"
                    });
                }

                await applications.insertOne({
                    usn: student.usn,
                    name: student.fullname,
                    email: student.email,
                    driveId: drive._id,
                    company: drive.company,
                    role: drive.role,
                    status: "Applied",
                    appliedDate: new Date()
                });

                res.status(201).json({
                    success: true,
                    message: "Application submitted successfully"
                });

            } catch (error) {
                res.status(500).json({
                    success: false,
                    message: "Application failed"
                });
            }
        }
    );

    app.get(
        "/api/applications",
        requireAdmin,
        async (req, res) => {
            try {
                const data =
                    await applications.find()
                    .sort({
                        appliedDate: -1
                    })
                    .toArray();

                res.json({
                    success: true,
                    data
                });

            } catch (error) {
                res.status(500).json({
                    success: false,
                    message: "Unable to fetch applications"
                });
            }
        }
    );

    app.get(
        "/api/student/applications",
        requireStudent,
        async (req, res) => {
            try {
                const data =
                    await applications.find({
                        usn: req.session.student
                    })
                    .sort({
                        appliedDate: -1
                    })
                    .toArray();

                res.json({
                    success: true,
                    data
                });

            } catch (error) {
                res.status(500).json({
                    success: false,
                    message: "Unable to fetch applications"
                });
            }
        }
    );

    app.get(
        "/api/hr/applications",
        requireHR,
        async (req, res) => {
            try {
                const data =
                    await applications.find({
                        company: req.session.hr
                    })
                    .sort({
                        appliedDate: -1
                    })
                    .toArray();

                res.json({
                    success: true,
                    data
                });

            } catch (error) {
                res.status(500).json({
                    success: false,
                    message: "Unable to fetch HR applications"
                });
            }
        }
    );

    app.put(
        "/api/applications/:id/shortlist",
        requireHR,
        async (req, res) => {
            try {
                const id = getId(req.params.id);

                if (!id) {
                    return res.status(400).json({
                        success: false,
                        message: "Invalid application ID"
                    });
                }

                const application =
                    await applications.findOne({
                        _id: id,
                        company: req.session.hr
                    });

                if (!application) {
                    return res.status(404).json({
                        success: false,
                        message: "Application not found"
                    });
                }

                await applications.updateOne(
                    {
                        _id: id
                    },
                    {
                        $set: {
                            status: "Shortlisted"
                        }
                    }
                );

                res.json({
                    success: true,
                    message: "Student shortlisted"
                });

            } catch (error) {
                res.status(500).json({
                    success: false,
                    message: "Unable to shortlist"
                });
            }
        }
    );

    app.put(
        "/api/applications/:id/reject",
        requireHR,
        async (req, res) => {
            try {
                const id = getId(req.params.id);

                const application =
                    await applications.findOne({
                        _id: id,
                        company: req.session.hr
                    });

                if (!application) {
                    return res.status(404).json({
                        success: false,
                        message: "Application not found"
                    });
                }

                await applications.updateOne(
                    {
                        _id: id
                    },
                    {
                        $set: {
                            status: "Rejected"
                        }
                    }
                );

                res.json({
                    success: true,
                    message: "Student rejected"
                });

            } catch (error) {
                res.status(500).json({
                    success: false,
                    message: "Unable to reject application"
                });
            }
        }
    );

    app.put(
        "/api/applications/:id/select",
        requireHR,
        async (req, res) => {
            try {
                const id = getId(req.params.id);

                const application =
                    await applications.findOne({
                        _id: id,
                        company: req.session.hr
                    });

                if (!application) {
                    return res.status(404).json({
                        success: false,
                        message: "Application not found"
                    });
                }

                await applications.updateOne(
                    {
                        _id: id
                    },
                    {
                        $set: {
                            status: "Selected"
                        }
                    }
                );

                res.json({
                    success: true,
                    message: "Student selected"
                });

            } catch (error) {
                res.status(500).json({
                    success: false,
                    message: "Unable to select student"
                });
            }
        }
    );

    app.put(
        "/api/applications/:id/interview",
        requireHR,
        async (req, res) => {
            try {
                const id = getId(req.params.id);

                const application =
                    await applications.findOne({
                        _id: id,
                        company: req.session.hr
                    });

                if (!application) {
                    return res.status(404).json({
                        success: false,
                        message: "Application not found"
                    });
                }

                await applications.updateOne(
                    {
                        _id: id
                    },
                    {
                        $set: {
                            status:
                                "Interview Scheduled",
                            interviewDate:
                                req.body.date,
                            interviewTime:
                                req.body.time,
                            interviewMode:
                                req.body.mode
                        }
                    }
                );

                res.json({
                    success: true,
                    message: "Interview scheduled"
                });

            } catch (error) {
                res.status(500).json({
                    success: false,
                    message: "Unable to schedule interview"
                });
            }
        }
    );

    app.get(
        "/api/interview-slots",
        requireHR,
        async (req, res) => {
            try {
                const data =
                    await interviewSlots.find({
                        company: req.session.hr
                    })
                    .sort({
                        date: 1,
                        time: 1
                    })
                    .toArray();

                res.json({
                    success: true,
                    data
                });

            } catch (error) {
                res.status(500).json({
                    success: false,
                    message: "Unable to fetch interview slots"
                });
            }
        }
    );

    app.post(
        "/api/interview-slots",
        requireHR,
        async (req, res) => {
            try {
                const driveId =
                    getId(req.body.driveId);

                if (!driveId) {
                    return res.status(400).json({
                        success: false,
                        message: "Invalid drive ID"
                    });
                }

                const drive =
                    await drives.findOne({
                        _id: driveId,
                        company: req.session.hr
                    });

                if (!drive) {
                    return res.status(404).json({
                        success: false,
                        message: "Drive not found"
                    });
                }

                await interviewSlots.insertOne({
                    company: req.session.hr,
                    driveId,
                    date: req.body.date,
                    time: req.body.time,
                    mode: req.body.mode,
                    booked: false,
                    studentUSN: null,
                    createdAt: new Date()
                });

                res.status(201).json({
                    success: true,
                    message: "Interview slot created"
                });

            } catch (error) {
                res.status(500).json({
                    success: false,
                    message: "Unable to create slot"
                });
            }
        }
    );

    app.get(
        "/api/student/interview-slots/:driveId",
        requireStudent,
        async (req, res) => {
            try {
                const driveId =
                    getId(req.params.driveId);

                const application =
                    await applications.findOne({
                        usn: req.session.student,
                        driveId,
                        status: "Shortlisted"
                    });

                if (!application) {
                    return res.status(403).json({
                        success: false,
                        message:
                            "You are not shortlisted for this drive"
                    });
                }

                const slots =
                    await interviewSlots.find({
                        driveId,
                        booked: false
                    })
                    .sort({
                        date: 1,
                        time: 1
                    })
                    .toArray();

                res.json({
                    success: true,
                    data: slots
                });

            } catch (error) {
                res.status(500).json({
                    success: false,
                    message: "Unable to load slots"
                });
            }
        }
    );

    app.post(
        "/api/student/interview-slots/book",
        requireStudent,
        async (req, res) => {
            try {
                const slotId =
                    getId(req.body.slotId);

                const driveId =
                    getId(req.body.driveId);

                const application =
                    await applications.findOne({
                        usn: req.session.student,
                        driveId,
                        status: "Shortlisted"
                    });

                if (!application) {
                    return res.status(403).json({
                        success: false,
                        message:
                            "You are not shortlisted"
                    });
                }

                const slot =
                    await interviewSlots.findOneAndUpdate(
                        {
                            _id: slotId,
                            driveId,
                            booked: false
                        },
                        {
                            $set: {
                                booked: true,
                                studentUSN:
                                    req.session.student,
                                bookedAt: new Date()
                            }
                        },
                        {
                            returnDocument: "after"
                        }
                    );

                if (!slot) {
                    return res.status(409).json({
                        success: false,
                        message:
                            "Slot already booked"
                    });
                }

                const bookedSlot =
                    slot.value || slot;

                await applications.updateOne(
                    {
                        _id: application._id
                    },
                    {
                        $set: {
                            status:
                                "Interview Scheduled",
                            interviewSlotId:
                                slotId,
                            interviewDate:
                                bookedSlot.date,
                            interviewTime:
                                bookedSlot.time,
                            interviewMode:
                                bookedSlot.mode
                        }
                    }
                );

                res.json({
                    success: true,
                    message:
                        "Interview slot booked successfully"
                });

            } catch (error) {
                console.error(error);

                res.status(500).json({
                    success: false,
                    message: "Unable to book slot"
                });
            }
        }
    );

    app.get(
        "/api/hr/dashboard",
        requireHR,
        async (req, res) => {
            try {
                const data =
                    await applications.find({
                        company: req.session.hr
                    }).toArray();

                const company =
                    await companies.findOne(
                        {
                            company: req.session.hr
                        },
                        {
                            projection: {
                                password: 0,
                                logo: 0
                            }
                        }
                    );

                const drivesList =
                    await drives.find({
                        company: req.session.hr
                    }).toArray();

                const slots =
                    await interviewSlots.find({
                        company: req.session.hr
                    }).toArray();

                res.json({
                    success: true,
                    data: {
                        company,
                        applications: data,
                        drives: drivesList,
                        interviewSlots: slots
                    }
                });

            } catch (error) {
                res.status(500).json({
                    success: false,
                    message: "Unable to load HR dashboard"
                });
            }
        }
    );

    app.get(
        "/api/ats/scan/:usn/:driveId",
        requireHR,
        async (req, res) => {
            try {
                const usn =
                    req.params.usn.toUpperCase();

                const driveId =
                    getId(req.params.driveId);

                const student =
                    await students.findOne({
                        usn
                    });

                if (!student) {
                    return res.status(404).json({
                        success: false,
                        message: "Student not found"
                    });
                }

                if (!student.resume) {
                    return res.status(400).json({
                        success: false,
                        message:
                            "Student has not uploaded a resume"
                    });
                }

                const drive =
                    await drives.findOne({
                        _id: driveId
                    });

                if (!drive) {
                    return res.status(404).json({
                        success: false,
                        message: "Drive not found"
                    });
                }

                const application =
                    await applications.findOne({
                        usn,
                        driveId
                    });

                if (!application) {
                    return res.status(400).json({
                        success: false,
                        message:
                            "Student has not applied for this drive"
                    });
                }

                const resumeBuffer =
                    convertBinaryToBuffer(
                        student.resume
                    );

                if (!resumeBuffer) {
                    return res.status(500).json({
                        success: false,
                        message:
                            "Invalid resume data"
                    });
                }

                const parser =
                    new PDFParse({
                        data: resumeBuffer
                    });

                const pdfData =
                    await parser.getText();

                const resumeText =
                    pdfData.text || "";

                await parser.destroy();

                if (!resumeText.trim()) {
                    return res.status(400).json({
                        success: false,
                        message:
                            "No text could be extracted from PDF"
                    });
                }

                const ats =
                    calculateATS(
                        resumeText,
                        drive.description || ""
                    );

                const status =
                    ats.score > 70
                        ? "Shortlisted"
                        : application.status;

                await applications.updateOne(
                    {
                        _id: application._id
                    },
                    {
                        $set: {
                            status,
                            atsScore: ats.score,
                            matchedSkills:
                                ats.matchedSkills,
                            missingSkills:
                                ats.missingSkills,
                            atsResult:
                                ats.result,
                            atsScannedAt:
                                new Date()
                        }
                    }
                );

                res.json({
                    success: true,
                    data: {
                        student: {
                            usn: student.usn,
                            fullname:
                                student.fullname,
                            email:
                                student.email
                        },
                        drive: {
                            id: drive._id,
                            company:
                                drive.company,
                            role:
                                drive.role
                        },
                        ats
                    }
                });

            } catch (error) {
                console.error(
                    "ATS ERROR:",
                    error
                );

                res.status(500).json({
                    success: false,
                    message:
                        "ATS scanning failed",
                    error: error.message
                });
            }
        }
    );

    app.get(
        "/api/announcements",
        async (req, res) => {
            try {
                const data =
                    await announcements.find()
                    .sort({
                        date: -1
                    })
                    .toArray();

                res.json({
                    success: true,
                    data
                });

            } catch (error) {
                res.status(500).json({
                    success: false,
                    message:
                        "Unable to fetch announcements"
                });
            }
        }
    );

    app.post(
        "/api/announcements",
        requireAdmin,
        async (req, res) => {
            try {
                if (
                    !req.body.title ||
                    !req.body.message
                ) {
                    return res.status(400).json({
                        success: false,
                        message:
                            "Title and message are required"
                    });
                }

                await announcements.insertOne({
                    title:
                        req.body.title,
                    message:
                        req.body.message,
                    date: new Date()
                });

                res.status(201).json({
                    success: true,
                    message:
                        "Announcement added successfully"
                });

            } catch (error) {
                res.status(500).json({
                    success: false,
                    message:
                        "Unable to add announcement"
                });
            }
        }
    );

    app.delete(
        "/api/announcements/:id",
        requireAdmin,
        async (req, res) => {
            try {
                const id =
                    getId(req.params.id);

                const result =
                    await announcements.deleteOne({
                        _id: id
                    });

                if (!result.deletedCount) {
                    return res.status(404).json({
                        success: false,
                        message:
                            "Announcement not found"
                    });
                }

                res.json({
                    success: true,
                    message:
                        "Announcement deleted successfully"
                });

            } catch (error) {
                res.status(500).json({
                    success: false,
                    message:
                        "Unable to delete announcement"
                });
            }
        }
    );

    app.use((req, res) => {
        res.status(404).json({
            success: false,
            message: "API endpoint not found",
            path: req.originalUrl
        });
    });

    const PORT = process.env.PORT || 5000;

    app.listen(PORT, () => {
        console.log(
            `Server running on port ${PORT}`
        );
    });
}

main().catch(error => {
    console.error(
        "SERVER START ERROR:",
        error
    );
});
