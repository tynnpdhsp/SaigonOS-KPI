// SPDX-License-Identifier: Apache-2.0
import dashboard from "../../../docs/images/dashboard.png";
import mobile from "../../../docs/images/mobile.png";
import { REPO } from "../app/project";
import { BASE } from "../app/routes";
import { PublicFooter } from "../components/PublicFooter";
import { login } from "../services/auth";

export function Portal() {
  return (
    <div className="portal">
      <section className="portal-hero">
        <div className="portal-drum" style={{ backgroundImage: `url(${BASE}trong-dong.webp)` }} aria-hidden="true" />
        <header className="portal-head">
          <nav className="portal-inner portal-nav">
            <div className="portal-links">
              <a href={`${REPO}/blob/main/docs/user-guide/README.md`} target="_blank" rel="noreferrer">
                Hướng dẫn sử dụng
              </a>
            </div>
            <button type="button" className="portal-login" onClick={login}>
              Đăng nhập
            </button>
          </nav>
        </header>
        <div className="portal-inner portal-intro">
          <h1>Đánh giá công chức theo KPI</h1>
          <p>
            Ứng dụng theo dõi, đánh giá kết quả thực hiện nhiệm vụ của công chức hằng tháng theo{" "}
            <span className="nowrap">Nghị định 335/2025/NĐ-CP</span>.
          </p>
        </div>
      </section>
      <div className="portal-devices">
        <div className="portal-laptop">
          <div className="portal-laptop-screen">
            <img src={dashboard} alt="Bảng điều khiển của ứng dụng trên máy tính" />
          </div>
          <div className="portal-laptop-base" />
        </div>
        <div className="portal-phone">
          <img src={mobile} alt="Trang Điểm của tôi trên điện thoại" />
        </div>
      </div>
      <PublicFooter />
    </div>
  );
}
