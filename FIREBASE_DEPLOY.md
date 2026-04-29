# Hướng dẫn Deploy FoxScore UA Dashboard lên Firebase

## 1. Cài đặt Firebase CLI

```bash
npm install -g firebase-tools
firebase login
```

## 2. Tạo Firebase Project

1. Truy cập [Firebase Console](https://console.firebase.google.com/)
2. Tạo project mới (ví dụ: `foxscore-ua-dashboard`)
3. Bật **Authentication** → Sign-in method → Email/Password (Enable)
4. Bật **Firestore Database** → Create database → Start in production mode

## 3. Cấu hình Firestore Rules

Vào Firestore → Rules, paste nội dung sau:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Users collection - chứa thông tin role
    match /users/{userId} {
      allow read: if request.auth != null;
      allow write: if request.auth != null && 
        get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role == 'admin';
    }
    
    // Data collection - chứa dữ liệu UA
    match /data/{docId} {
      allow read: if request.auth != null;
      allow write: if request.auth != null && 
        get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role in ['admin', 'editor'];
    }
  }
}
```

## 4. Tạo User và gán Role

### Tạo user đầu tiên (Admin):
1. Firebase Console → Authentication → Add user
2. Nhập email + password cho Admin (ví dụ: donny@foxscore.com)
3. Copy UID của user vừa tạo

### Gán role trong Firestore:
1. Firestore → Start collection → `users`
2. Document ID = UID của user
3. Thêm field:
   - `email`: (string) donny@foxscore.com
   - `role`: (string) admin
   - `name`: (string) Thuong Phan

### Tạo thêm user khác:
- **Biên tập viên (editor)**: Có thể nhập liệu, không chỉnh sửa/xoá
- **Người xem (viewer)**: Chỉ xem, chọn time so sánh

## 5. Lấy Firebase Config

1. Firebase Console → Project Settings → General
2. Scroll xuống "Your apps" → Add app → Web
3. Copy `firebaseConfig` object:

```javascript
const firebaseConfig = {
  apiKey: "AIza...",
  authDomain: "foxscore-ua-dashboard.firebaseapp.com",
  projectId: "foxscore-ua-dashboard",
  storageBucket: "foxscore-ua-dashboard.appspot.com",
  messagingSenderId: "123456789",
  appId: "1:123456789:web:abc123"
};
```

4. Tạo file `.env` trong thư mục project:

```
VITE_FIREBASE_API_KEY=AIza...
VITE_FIREBASE_AUTH_DOMAIN=foxscore-ua-dashboard.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=foxscore-ua-dashboard
VITE_FIREBASE_STORAGE_BUCKET=foxscore-ua-dashboard.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=123456789
VITE_FIREBASE_APP_ID=1:123456789:web:abc123
```

## 6. Build và Deploy

```bash
# Cài dependencies
pnpm install

# Build production
pnpm build

# Init Firebase Hosting
firebase init hosting
# Chọn: dist/public làm public directory
# Chọn: Yes cho single-page app (rewrite all URLs to /index.html)

# Deploy
firebase deploy --only hosting
```

## 7. Cấu trúc Role

| Role | Xem Dashboard | Nhập liệu | Chỉnh sửa/Xoá | Quản lý User |
|------|:---:|:---:|:---:|:---:|
| **Admin** | ✅ | ✅ | ✅ | ✅ |
| **Editor** | ✅ | ✅ | ❌ | ❌ |
| **Viewer** | ✅ | ❌ | ❌ | ❌ |

## 8. Lưu ý quan trọng

- **Data hiện tại lưu localStorage**: Khi deploy, mỗi browser sẽ có data riêng
- **Để sync data giữa các user**: Cần upgrade lên Firestore storage (xem file `firebase-sync.ts`)
- **Bảo mật**: Không commit file `.env` lên git
- **Custom domain**: Có thể cấu hình trong Firebase Console → Hosting → Custom domain
