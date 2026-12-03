import { Suspense, lazy, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../api";
import { NIGERIAN_STATES, PROPERTY_TYPES } from "../format";
import { EMPTY_LISTING, amenitySlugs, checkImage, toFormData, toFormValues, validateListing } from "../listingForm";

const LocationPicker = lazy(() => import("../map/LocationPicker"));

function usePreview(file) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!file) return setUrl("");
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);
  return url;
}

function Field({ label, children, hint }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small className="muted">{hint}</small>}
    </label>
  );
}

export default function ListingForm() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [values, setValues] = useState(EMPTY_LISTING);
  const [mainPhoto, setMainPhoto] = useState(null);
  const [existingMain, setExistingMain] = useState("");
  const [photos, setPhotos] = useState([]); // saved gallery photos (edit mode)
  const [newPhotos, setNewPhotos] = useState([]); // files queued for upload
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const mainPreview = usePreview(mainPhoto);
  const [facets, setFacets] = useState(null);
  const [allAmenities, setAllAmenities] = useState([]);
  const [chosenAmenities, setChosenAmenities] = useState([]);

  useEffect(() => {
    api.facets().then(setFacets).catch(() => {});
    api.amenities().then(setAllAmenities).catch(() => {});
  }, []);

  // Suggest areas that already have listings in the chosen state, so spellings stay consistent.
  const citySuggestions = facets?.states.find((st) => st.state === values.state)?.cities.map((c) => c.city) || [];

  useEffect(() => {
    if (!isEdit) return;
    api
      .listing(id)
      .then((listing) => {
        setValues(toFormValues(listing));
        setChosenAmenities(amenitySlugs(listing));
        setExistingMain(listing.main_photo || "");
        setPhotos(listing.photos);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id, isEdit]);

  const update = (event) => {
    const { name, value, type, checked } = event.target;
    setValues((v) => ({ ...v, [name]: type === "checkbox" ? checked : value }));
  };

  const pickMainPhoto = (event) => {
    const file = event.target.files[0];
    if (!file) return;
    const problem = checkImage(file);
    if (problem) return setError(problem);
    setError("");
    setMainPhoto(file);
  };

  const pickGallery = (event) => {
    const files = Array.from(event.target.files);
    const problem = files.map(checkImage).find(Boolean);
    if (problem) return setError(problem);
    setError("");
    setNewPhotos((queued) => [...queued, ...files]);
    event.target.value = "";
  };

  const removeSavedPhoto = async (photo) => {
    try {
      await api.deletePhoto(id, photo.id);
      setPhotos((list) => list.filter((p) => p.id !== photo.id));
    } catch (err) {
      setError(err.message);
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    const problem = validateListing(values);
    if (problem) return setError(problem);

    setSaving(true);
    setError("");
    try {
      const body = toFormData(values, mainPhoto, chosenAmenities);
      const saved = isEdit ? await api.updateListing(id, body) : await api.createListing(body);
      for (const file of newPhotos) {
        await api.uploadPhoto(saved.id, file);
      }
      navigate("/agent/listings");
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  if (loading) return <p>Loading…</p>;

  return (
    <form className="listing-form" onSubmit={submit}>
      <div className="page-head">
        <h1>{isEdit ? "Edit property" : "Add a property"}</h1>
        <Link to="/agent/listings">Cancel</Link>
      </div>

      <section className="panel">
        <h2>Basics</h2>
        <div className="form-grid">
          <Field label="Listing type">
            <select name="purpose" value={values.purpose} onChange={update}>
              <option value="sale">For sale</option>
              <option value="rent">For rent (price per year)</option>
            </select>
          </Field>
          <Field label="Title">
            <input name="title" required maxLength={200} value={values.title} onChange={update} />
          </Field>
          <Field label="Property type">
            <select name="property_type" value={values.property_type} onChange={update}>
              {PROPERTY_TYPES.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          <Field label={values.purpose === "rent" ? "Rent per year (₦)" : "Price (₦)"}>
            <input name="price" type="number" min="0" step="1000" required value={values.price} onChange={update} />
          </Field>
        </div>
        <Field label="Description">
          <textarea name="description" rows={5} value={values.description} onChange={update} />
        </Field>
      </section>

      <section className="panel">
        <h2>Location</h2>
        <div className="form-grid">
          <Field label="Street address">
            <input name="address" required value={values.address} onChange={update} />
          </Field>
          <Field label="State">
            <select name="state" required value={values.state} onChange={update}>
              <option value="" disabled>
                Choose a state
              </option>
              {NIGERIAN_STATES.map((st) => (
                <option key={st} value={st}>
                  {st === "Abuja" ? "Abuja (FCT)" : st}
                </option>
              ))}
            </select>
          </Field>
          <Field label="City / area" hint={citySuggestions.length ? "Pick a suggestion or type a new area" : undefined}>
            <input name="city" required list="city-suggestions" value={values.city} onChange={update} />
            <datalist id="city-suggestions">
              {citySuggestions.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </Field>
        </div>
      </section>

      <section className="panel">
        <h2>Map pin</h2>
        <Suspense fallback={<div className="map map--picker map--loading">Loading map…</div>}>
          <LocationPicker
            value={values.latitude && values.longitude ? [Number(values.latitude), Number(values.longitude)] : null}
            onChange={(point) =>
              setValues((v) => ({
                ...v,
                latitude: point ? String(point[0]) : "",
                longitude: point ? String(point[1]) : "",
              }))
            }
            address={[values.address, values.city, values.state].filter(Boolean).join(", ")}
          />
        </Suspense>
      </section>

      <section className="panel">
        <h2>Details</h2>
        <div className="form-grid form-grid--4">
          {[
            ["bedrooms", "Bedrooms"],
            ["bathrooms", "Bathrooms"],
            ["garage", "Garage spaces"],
          ].map(([name, label]) => (
            <Field key={name} label={label}>
              <input name={name} type="number" min="0" value={values[name]} onChange={update} />
            </Field>
          ))}
          <Field label="Size (sqft)" hint="Optional">
            <input name="sqft" type="number" min="0" value={values.sqft} onChange={update} />
          </Field>
        </div>
      </section>

      <section className="panel">
        <h2>Amenities</h2>
        <div className="amenity-picker">
          {allAmenities.map((a) => {
            const checked = chosenAmenities.includes(a.slug);
            return (
              <label key={a.slug} className={`amenity-option ${checked ? "is-checked" : ""}`}>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() =>
                    setChosenAmenities((list) => (checked ? list.filter((s) => s !== a.slug) : [...list, a.slug]))
                  }
                />
                {a.name}
              </label>
            );
          })}
        </div>
      </section>

      <section className="panel">
        <h2>Photos</h2>
        <Field label="Main photo" hint="Shown on search results. JPG or PNG, up to 5 MB.">
          <input type="file" accept="image/*" onChange={pickMainPhoto} />
        </Field>
        {(mainPreview || existingMain) && (
          <img className="main-preview" src={mainPreview || existingMain} alt="Main photo preview" />
        )}

        <Field label="Gallery photos" hint="Add up to 12. They upload when you save.">
          <input type="file" accept="image/*" multiple onChange={pickGallery} />
        </Field>
        <div className="gallery">
          {photos.map((photo) => (
            <figure key={photo.id}>
              <img src={photo.image} alt="" />
              <button type="button" className="remove" onClick={() => removeSavedPhoto(photo)}>
                Remove
              </button>
            </figure>
          ))}
          {newPhotos.map((file, index) => (
            <QueuedPhoto
              key={`${file.name}-${index}`}
              file={file}
              onRemove={() => setNewPhotos((list) => list.filter((_, i) => i !== index))}
            />
          ))}
        </div>
      </section>

      <section className="panel publish">
        <label className="checkbox">
          <input type="checkbox" name="is_published" checked={values.is_published} onChange={update} />
          Publish now (untick to save as a draft only you can see)
        </label>
        {error && <p className="error">{error}</p>}
        <button type="submit" disabled={saving}>
          {saving ? "Saving…" : isEdit ? "Save changes" : "Create listing"}
        </button>
      </section>
    </form>
  );
}

function QueuedPhoto({ file, onRemove }) {
  const url = usePreview(file);
  return (
    <figure className="queued">
      {url && <img src={url} alt="" />}
      <figcaption>Not uploaded yet</figcaption>
      <button type="button" className="remove" onClick={onRemove}>
        Remove
      </button>
    </figure>
  );
}
