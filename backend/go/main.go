package main

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"log"
	"math/rand"
	"net"
	"path/filepath"
	"net/http"
	"net/smtp"
	"os"
	"io"
	"strconv"
	"strings"
	"sync"
	"time"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"
)

type Checklist struct {
	UserID string            `bson:"userId" json:"userId"`
	Items  map[string]bool   `bson:"items" json:"items"`
	TS     time.Time         `bson:"ts" json:"ts"`
}

type ChatReq struct {
	UserID   string `json:"userId"`
	Message  string `json:"message"`
	Country  string `json:"country"`
	CountryN string `json:"countryName"`
}
type ChatResp struct {
	Reply string `json:"reply"`
}

type WBResp struct {
	LifeExpectancy       any `json:"lifeExpectancy"`
	MortalityUnder5      any `json:"mortalityUnder5"`
	HealthSpendPerCapita any `json:"healthSpendPerCapita"`
	Obesity18Plus        any `json:"obesity18plus"`
	Population           any `json:"population"`
}

type Server struct {
	db     *mongo.Database
	client *http.Client
	pyURL  string
	// auth
	otpMu sync.Mutex
	otps  map[string]otpCode
	sess  map[string]session
	smtp  smtpConfig
	secret string
}

type otpCode struct {
	Code string
	Exp  time.Time
}
type session struct {
	Token  string
	Email  string
	Exp    time.Time
}
type smtpConfig struct {
	Host string
	Port int
	User string
	Pass string
	From string
}

func cors(h http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
		w.Header().Set("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS")
		if r.Method == http.MethodOptions {
			w.WriteHeader(200)
			return
		}
		h.ServeHTTP(w, r)
	})
}

func (s *Server) writeJSON(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(v)
}

func (s *Server) indicators(w http.ResponseWriter, r *http.Request) {
	c := r.URL.Query().Get("country")
	if c == "" {
		c = "THA"
	}
	api := "https://api.worldbank.org/v2"
	ids := map[string]string{
		"lifeExpectancy":        "SP.DYN.LE00.IN",
		"mortalityUnder5":       "SH.DYN.MORT",
		"healthSpendPerCapita":  "SH.XPD.CHEX.PC.CD",
		"obesity18plus":         "SH.STA.OB18.ZS",
		"population":            "SP.POP.TOTL",
	}
	getLatest := func(ind string) (map[string]any, error) {
		url := api + "/country/" + c + "/indicator/" + ind + "?format=json&per_page=60"
		res, err := s.client.Get(url)
		if err != nil {
			return nil, err
		}
		defer res.Body.Close()
		var data []any
		if err := json.NewDecoder(res.Body).Decode(&data); err != nil {
			return nil, err
		}
		arr, _ := data[1].([]any)
		for _, v := range arr {
			m := v.(map[string]any)
			if m["value"] != nil {
				return map[string]any{
					"value": m["value"],
					"date":  m["date"],
				}, nil
			}
		}
		return map[string]any{"value": nil, "date": nil}, nil
	}
	out := map[string]any{}
	for k, id := range ids {
		latest, err := getLatest(id)
		if err != nil {
			out[k] = map[string]any{"value": nil, "date": nil}
			continue
		}
		out[k] = latest
	}
	s.writeJSON(w, out)
}

func planFromIndicators(ind map[string]any) map[string][]string {
	short := []string{"ความปลอดภัยการขับขี่และป้องกันหกล้ม", "การนอน 7–9 ชม. และตารางสม่ำเสมอ", "แรงต้าน 2–3 วัน/สัปดาห์ และแอโรบิก"}
	long := []string{"โปรแกรมคงเส้นคงวา ออกกำลัง อาหาร นอน วัคซีน", "ติดตามตัวชี้วัดสุขภาพส่วนบุคคลตามช่วงวัย"}
	get := func(k string) float64 {
		v := ind[k].(map[string]any)["value"]
		if v == nil { return 0 }
		switch t := v.(type) {
		case float64:
			return t
		case int:
			return float64(t)
		case json.Number:
			f, _ := t.Float64()
			return f
		default:
			return 0
		}
	}
	life := get("lifeExpectancy")
	mort := get("mortalityUnder5")
	spend := get("healthSpendPerCapita")
	obes := get("obesity18plus")
	if obes > 25 {
		short = append(short, "โภชนาการ: จำกัด ultraprocessed เพิ่มไฟเบอร์ โปรตีนพอดี")
	}
	if spend < 500 {
		short = append(short, "โฟกัสป้องกันขั้นต้น ตรวจสุขภาพพื้นฐานกับแพทย์")
	}
	if mort > 10 {
		short = append(short, "ใส่ใจสุขภาพเด็ก วัคซีนและโภชนาการ")
	}
	if life < 75 {
		long = append(long, "แผนลดปัจจัยเสี่ยงหัวใจและหลอดเลือด")
	}
	return map[string][]string{"shortTerm": short, "longTerm": long}
}

func (s *Server) plan(w http.ResponseWriter, r *http.Request) {
	c := r.URL.Query().Get("country")
	if c == "" { c = "THA" }
	req, _ := http.NewRequestWithContext(r.Context(), "GET", r.Host, nil)
	_ = req
	api := "https://api.worldbank.org/v2"
	ids := map[string]string{
		"lifeExpectancy":        "SP.DYN.LE00.IN",
		"mortalityUnder5":       "SH.DYN.MORT",
		"healthSpendPerCapita":  "SH.XPD.CHEX.PC.CD",
		"obesity18plus":         "SH.STA.OB18.ZS",
		"population":            "SP.POP.TOTL",
	}
	getLatest := func(ind string) (map[string]any, error) {
		url := api + "/country/" + c + "/indicator/" + ind + "?format=json&per_page=60"
		res, err := s.client.Get(url)
		if err != nil {
			return nil, err
		}
		defer res.Body.Close()
		var data []any
		if err := json.NewDecoder(res.Body).Decode(&data); err != nil {
			return nil, err
		}
		arr, _ := data[1].([]any)
		for _, v := range arr {
			m := v.(map[string]any)
			if m["value"] != nil {
				return map[string]any{
					"value": m["value"],
					"date":  m["date"],
				}, nil
			}
		}
		return map[string]any{"value": nil, "date": nil}, nil
	}
	out := map[string]any{}
	for k, id := range ids {
		latest, err := getLatest(id)
		if err != nil {
			out[k] = map[string]any{"value": nil, "date": nil}
			continue
		}
		out[k] = latest
	}
	plan := planFromIndicators(out)
	s.writeJSON(w, plan)
}

func (s *Server) sendEmail(to, subject, body string) error {
	if s.smtp.Host == "" || s.smtp.From == "" {
		log.Printf("[OTP-DEV] %s -> %s", to, body)
		return nil
	}
	addr := fmt.Sprintf("%s:%d", s.smtp.Host, s.smtp.Port)
	auth := smtp.PlainAuth("", s.smtp.User, s.smtp.Pass, s.smtp.Host)
	msg := "From: " + s.smtp.From + "\r\n" +
		"To: " + to + "\r\n" +
		"Subject: " + subject + "\r\n\r\n" +
		body + "\r\n"
	return smtp.SendMail(addr, auth, s.smtp.From, []string{to}, []byte(msg))
}

func (s *Server) requestOTP(w http.ResponseWriter, r *http.Request) {
	type req struct{ Email string `json:"email"` }
	var b req
	if err := json.NewDecoder(r.Body).Decode(&b); err != nil || b.Email == "" {
		http.Error(w, "bad json", 400); return
	}
	code := fmt.Sprintf("%06d", rand.Intn(1000000))
	s.otpMu.Lock()
	if s.otps == nil { s.otps = map[string]otpCode{} }
	s.otps[strings.ToLower(b.Email)] = otpCode{Code: code, Exp: time.Now().Add(10*time.Minute)}
	s.otpMu.Unlock()
	_ = s.sendEmail(b.Email, "Your OTP Code", "Your verification code is: "+code)
	s.writeJSON(w, map[string]any{"ok": true})
}

func (s *Server) verifyOTP(w http.ResponseWriter, r *http.Request) {
	type req struct{ Email, Code string `json:"email","code"` }
	var b req
	if err := json.NewDecoder(r.Body).Decode(&b); err != nil || b.Email == "" || b.Code == "" {
		http.Error(w, "bad json", 400); return
	}
	email := strings.ToLower(b.Email)
	s.otpMu.Lock()
	rec, ok := s.otps[email]
	if !ok || time.Now().After(rec.Exp) || rec.Code != b.Code {
		s.otpMu.Unlock()
		http.Error(w, "invalid code", 401); return
	}
	delete(s.otps, email)
	if s.sess == nil { s.sess = map[string]session{} }
	token := make([]byte, 16); _, _ = rand.Read(token)
	tokenStr := hex.EncodeToString(token)
	s.sess[tokenStr] = session{Token: tokenStr, Email: email, Exp: time.Now().Add(24*time.Hour)}
	s.otpMu.Unlock()
	resp := map[string]any{"token": tokenStr, "email": email, "userId": email}
	s.writeJSON(w, resp)
}

func (s *Server) me(w http.ResponseWriter, r *http.Request) {
	auth := r.Header.Get("Authorization")
	if strings.HasPrefix(auth, "Bearer ") { auth = strings.TrimPrefix(auth, "Bearer ") }
	s.otpMu.Lock()
	defer s.otpMu.Unlock()
	if sess, ok := s.sess[auth]; ok && time.Now().Before(sess.Exp) {
		s.writeJSON(w, map[string]any{"email": sess.Email, "userId": sess.Email})
		return
	}
	http.Error(w, "unauthorized", 401)
}

func (s *Server) getChecklist(w http.ResponseWriter, r *http.Request) {
	user := r.URL.Query().Get("userId")
	if user == "" {
		http.Error(w, "userId required", 400)
		return
	}
	// Fallback when DB is not configured
	if s.db == nil {
		s.writeJSON(w, Checklist{UserID: user, Items: map[string]bool{}, TS: time.Now()})
		return
	}
	var doc Checklist
	err := s.db.Collection("checklists").FindOne(r.Context(), bson.M{"userId": user}).Decode(&doc)
	if err != nil {
		if err == mongo.ErrNoDocuments {
			s.writeJSON(w, Checklist{UserID: user, Items: map[string]bool{}, TS: time.Now()})
			return
		}
		http.Error(w, "db error", 500)
		return
	}
	s.writeJSON(w, doc)
}

func (s *Server) setChecklist(w http.ResponseWriter, r *http.Request) {
	var body Checklist
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		http.Error(w, "bad json", 400)
		return
	}
	if body.UserID == "" {
		http.Error(w, "userId required", 400)
		return
	}
	body.TS = time.Now()
	// Fallback when DB is not configured
	if s.db == nil {
		s.writeJSON(w, body)
		return
	}
	_, err := s.db.Collection("checklists").UpdateOne(r.Context(),
		bson.M{"userId": body.UserID},
		bson.M{"$set": body},
		options.Update().SetUpsert(true),
	)
	if err != nil {
		http.Error(w, "db error", 500)
		return
	}
	s.writeJSON(w, body)
}

func (s *Server) chatProxy(w http.ResponseWriter, r *http.Request) {
	if s.pyURL == "" {
		http.Error(w, "python service url not configured", 500)
		return
	}
	var req ChatReq
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "bad json", 400)
		return
	}
	buf, _ := json.Marshal(req)
	httpReq, _ := http.NewRequestWithContext(r.Context(), "POST", strings.TrimRight(s.pyURL, "/")+"/chat", strings.NewReader(string(buf)))
	httpReq.Header.Set("Content-Type", "application/json")
	resp, err := s.client.Do(httpReq)
	if err != nil {
		http.Error(w, "python service error", 502)
		return
	}
	defer resp.Body.Close()
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(resp.StatusCode)
	_, _ = io.Copy(w, resp.Body)
}

 

func main() {
	mongoURI := os.Getenv("MONGO_URI")
	dbName := os.Getenv("DB_NAME")
	if dbName == "" {
		dbName = "longevity"
	}
	pyURL := os.Getenv("PY_SERVICE_URL")
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	var db *mongo.Database
	if mongoURI != "" {
		client, err := mongo.Connect(ctx, options.Client().ApplyURI(mongoURI))
		if err != nil {
			log.Fatal(err)
		}
		db = client.Database(dbName)
	}
	portNum, _ := strconv.Atoi(os.Getenv("SMTP_PORT"))
	smtpCfg := smtpConfig{
		Host: os.Getenv("SMTP_HOST"),
		Port: portNum,
        User: os.Getenv("SMTP_USER"),
        Pass: os.Getenv("SMTP_PASS"),
        From: os.Getenv("FROM_EMAIL"),
	}
	httpClient := &http.Client{
		Timeout: 15 * time.Second,
		Transport: &http.Transport{
			MaxIdleConnsPerHost: 10,
			DialContext: (&net.Dialer{
				Timeout:   10 * time.Second,
				KeepAlive: 30 * time.Second,
			}).DialContext,
		},
	}
	s := &Server{db: db, client: httpClient, pyURL: pyURL, smtp: smtpCfg, otps: map[string]otpCode{}, sess: map[string]session{}}
	mux := http.NewServeMux()
	mux.HandleFunc("/api/health/indicators", s.indicators)
	// auth
	mux.HandleFunc("/api/auth/request-otp", s.requestOTP)
	mux.HandleFunc("/api/auth/verify-otp", s.verifyOTP)
	mux.HandleFunc("/api/auth/me", s.me)
	mux.HandleFunc("/api/checklist", func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodGet {
			s.getChecklist(w, r)
			return
		}
		if r.Method == http.MethodPost || r.Method == http.MethodPut {
			s.setChecklist(w, r)
			return
		}
		w.WriteHeader(405)
	})
	mux.HandleFunc("/api/plan", s.plan)
	mux.HandleFunc("/api/chat", s.chatProxy)
	// Static serving for local dev (optional)
	if staticDir := os.Getenv("STATIC_DIR"); staticDir != "" {
		abs, _ := filepath.Abs(staticDir)
		fs := http.FileServer(http.Dir(abs))
		// Ensure index.html on root path
		mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
			// Only handle non-API paths
			if strings.HasPrefix(r.URL.Path, "/api/") {
				w.WriteHeader(404)
				return
			}
			if r.URL.Path == "/" {
				http.ServeFile(w, r, filepath.Join(abs, "index.html"))
				return
			}
			fs.ServeHTTP(w, r)
		})
		log.Println("serving static from", abs)
	}
	rand.Seed(time.Now().UnixNano())
	port := os.Getenv("PORT")
	if port == "" {
		port = "8000"
	}
	handler := cors(mux)
	log.Println("go-api listening on :" + port)
	http.ListenAndServe(":"+port, handler)
}

