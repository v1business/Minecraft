(() => {
    const supabaseUrl = "https://pardlskfyexyalxkskqg.supabase.co";
    const supabaseKey = "YOUR_ANON_PUBLIC_KEY";
    const hasSupabaseConfig =
        typeof window.supabase !== "undefined" &&
        supabaseKey &&
        supabaseKey !== "YOUR_ANON_PUBLIC_KEY";

    const supabase = hasSupabaseConfig
        ? window.supabase.createClient(supabaseUrl, supabaseKey)
        : null;

    let texturePacks = [];
    let uploadedImages = [null, null, null];

    function init() {
        const uploadForm = document.getElementById("uploadForm");
        if (!uploadForm) {
            console.warn("app.js: upload form not found.");
            return;
        }

        createImageUploadAreas();
        setupFilters();
        setupUploadForm();
        setupPackFileInfo();

        if (supabase) {
            loadPacks();
        } else {
            console.warn("app.js: add your Supabase anon public key in app.js to enable database features.");
        }
    }

    function setupFilters() {
        document.querySelectorAll(".filter-btn").forEach((btn) => {
            btn.addEventListener("click", () => {
                document.querySelectorAll(".filter-btn").forEach((item) => {
                    item.classList.remove("active");
                });
                btn.classList.add("active");
                renderAllPacks(btn.dataset.sort || "downloads");
            });
        });
    }

    function setupPackFileInfo() {
        const packFileInput = document.getElementById("packFile");
        if (!packFileInput) {
            return;
        }

        packFileInput.addEventListener("change", (event) => {
            const file = event.target.files[0];
            const fileInfo = document.getElementById("packFileInfo");

            if (!fileInfo) {
                return;
            }

            if (!file) {
                fileInfo.textContent = "";
                return;
            }

            if (file.size > 100 * 1024 * 1024) {
                alert("Texture pack must be less than 100MB");
                event.target.value = "";
                fileInfo.textContent = "";
                return;
            }

            fileInfo.textContent = `${file.name} (${(file.size / 1024 / 1024).toFixed(1)}MB)`;
        });
    }

    function setupUploadForm() {
        const originalForm = document.getElementById("uploadForm");
        const cleanForm = originalForm.cloneNode(true);
        originalForm.replaceWith(cleanForm);

        cleanForm.addEventListener("submit", async (event) => {
            event.preventDefault();

            if (!supabase) {
                alert("Add your Supabase anon public key in app.js before uploading.");
                return;
            }

            const name = document.getElementById("packName").value.trim();
            const desc = document.getElementById("packDesc").value.trim();
            const version = document.getElementById("minecraftVersion").value.trim();
            const file = document.getElementById("packFile").files[0];
            const validImages = uploadedImages.filter((img) => img !== null);

            if (!name || !desc || !version || !file || validImages.length !== 3) {
                alert("Please complete the form, select a ZIP file, and upload exactly 3 images.");
                return;
            }

            const submitBtn = document.getElementById("submitBtn");
            submitBtn.disabled = true;
            submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Uploading...';

            try {
                const timestamp = Date.now();
                const zipPath = `packs/${timestamp}-${file.name}`;

                const zipUpload = await supabase.storage.from("texture-packs").upload(zipPath, file);
                if (zipUpload.error) {
                    throw zipUpload.error;
                }

                const fileUrl = supabase.storage
                    .from("texture-packs")
                    .getPublicUrl(zipPath).data.publicUrl;

                const imageUrls = [];

                for (let index = 0; index < validImages.length; index += 1) {
                    const imageFile = validImages[index].file;
                    const imagePath = `images/${timestamp}-${index}-${imageFile.name}`;

                    const imageUpload = await supabase.storage
                        .from("pack-images")
                        .upload(imagePath, imageFile);

                    if (imageUpload.error) {
                        throw imageUpload.error;
                    }

                    const imageUrl = supabase.storage
                        .from("pack-images")
                        .getPublicUrl(imagePath).data.publicUrl;

                    imageUrls.push(imageUrl);
                }

                const insertResult = await supabase.from("packs").insert([{
                    name,
                    description: desc,
                    version,
                    downloads: 0,
                    file_url: fileUrl,
                    image1: imageUrls[0],
                    image2: imageUrls[1],
                    image3: imageUrls[2]
                }]);

                if (insertResult.error) {
                    throw insertResult.error;
                }

                alert("Upload successful!");
                cleanForm.reset();
                uploadedImages = [null, null, null];
                createImageUploadAreas();
                document.getElementById("packFileInfo").textContent = "";
                loadPacks();
            } catch (error) {
                console.error("Upload failed:", error);
                alert("Upload failed. Check the console and your Supabase setup.");
            } finally {
                submitBtn.disabled = false;
                submitBtn.innerHTML = '<i class="fas fa-times-circle"></i> Upload Pack (3 Images + Version Required)';
            }
        });
    }

    async function loadPacks() {
        const { data, error } = await supabase
            .from("packs")
            .select("*")
            .order("created_at", { ascending: false });

        if (error) {
            console.error("Failed to load packs:", error);
            return;
        }

        texturePacks = data.map((pack) => ({
            id: pack.id,
            name: pack.name,
            desc: pack.description,
            version: pack.version,
            downloads: pack.downloads || 0,
            preview: pack.image1,
            file: pack.file_url,
            date: pack.created_at || ""
        }));

        renderFeaturedPacks();
        renderAllPacks("downloads");
        updateStats();
    }

    function renderFeaturedPacks() {
        const featured = [...texturePacks]
            .sort((a, b) => b.downloads - a.downloads)
            .slice(0, 3);

        const featuredPacks = document.getElementById("featuredPacks");
        if (featuredPacks) {
            featuredPacks.innerHTML = featured.map(createPackCard).join("");
        }
    }

    function renderAllPacks(sortBy) {
        const allPacks = document.getElementById("allPacks");
        if (!allPacks) {
            return;
        }

        const sortedPacks = [...texturePacks];
        switch (sortBy) {
            case "name":
                sortedPacks.sort((a, b) => a.name.localeCompare(b.name));
                break;
            case "newest":
                sortedPacks.sort((a, b) => new Date(b.date) - new Date(a.date));
                break;
            default:
                sortedPacks.sort((a, b) => b.downloads - a.downloads);
                break;
        }

        allPacks.innerHTML = sortedPacks.map(createPackCard).join("");
    }

    function createPackCard(pack) {
        const preview = pack.preview || "https://via.placeholder.com/400x220/4ade80/ffffff?text=Texture+Pack";
        return `
            <div class="pack-card">
                <div class="pack-preview">
                    <img src="${preview}" alt="${escapeHtml(pack.name)}">
                </div>
                <div class="pack-info">
                    <h3 class="pack-title">${escapeHtml(pack.name)}</h3>
                    <p class="pack-desc">${escapeHtml(pack.desc || "")}</p>
                    <div class="pack-meta">
                        <span class="version-tag">MC ${escapeHtml(pack.version || "Unknown")}</span>
                        <div class="download-count">
                            <i class="fas fa-download"></i> ${(pack.downloads || 0).toLocaleString()} downloads
                        </div>
                    </div>
                    <a href="${preview}" class="download-btn" onclick="event.preventDefault(); window.open('${pack.file}', '_blank');">
                        <i class="fas fa-download"></i> Download Now
                    </a>
                </div>
            </div>
        `;
    }

    function updateStats() {
        const totalPacks = document.getElementById("totalPacks");
        const totalDownloads = document.getElementById("totalDownloads");

        if (totalPacks) {
            totalPacks.textContent = String(texturePacks.length);
        }

        if (totalDownloads) {
            const downloads = texturePacks.reduce((sum, pack) => sum + (pack.downloads || 0), 0);
            totalDownloads.textContent = downloads.toLocaleString();
        }
    }

    function createImageUploadAreas() {
        const container = document.getElementById("imagesContainer");
        if (!container) {
            return;
        }

        container.innerHTML = [0, 1, 2].map((index) => `
            <div class="image-upload-area" data-index="${index}">
                <i class="fas fa-image"></i>
                <div>Image ${index + 1}</div>
                <div class="image-label">${index === 0 ? "Main Preview" : "Gallery Image"}</div>
                <input type="file" accept="image/*" data-index="${index}">
            </div>
        `).join("");

        container.querySelectorAll('input[type="file"]').forEach((input) => {
            input.addEventListener("change", (event) => {
                handleImageUpload(event, Number(input.dataset.index));
            });
        });
    }

    function handleImageUpload(event, index) {
        const file = event.target.files[0];
        if (!file) {
            return;
        }

        uploadedImages[index] = { file };
        const uploadArea = event.target.closest(".image-upload-area");

        if (uploadArea) {
            uploadArea.classList.add("full");
            uploadArea.querySelector(".image-label").textContent = `${index === 0 ? "Main Preview" : "Gallery Image"} selected`;
        }
    }

    function escapeHtml(value) {
        return String(value)
            .replaceAll("&", "&amp;")
            .replaceAll("<", "&lt;")
            .replaceAll(">", "&gt;")
            .replaceAll('"', "&quot;")
            .replaceAll("'", "&#39;");
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }
})();
