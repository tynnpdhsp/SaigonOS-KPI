<!-- SPDX-License-Identifier: Apache-2.0 -->
# Căn cứ pháp lý

Trang này liệt kê các văn bản mà ứng dụng làm theo, cách ứng dụng hiểu những chỗ văn bản chưa nói rõ và những phần chỉ được mô phỏng. Mọi văn bản được đọc trực tiếp tại đường dẫn ghi trong bảng vào ngày 29/11/2026.

## Văn bản

| Văn bản | Cơ quan ban hành, ngày ký | Hiệu lực | Phần được dùng | Đường dẫn |
|---|---|---|---|---|
| Nghị định 335/2025/NĐ-CP quy định về đánh giá, xếp loại chất lượng đối với cơ quan hành chính nhà nước và công chức | Chính phủ, 21/12/2025 | Từ 01/01/2026. Chưa có văn bản sửa đổi, bổ sung | Chương III về công chức, Phụ lục I về tiêu chí chung, Mẫu số 01 và Mẫu số 02 ở Phụ lục II | [Bản ký số đăng trên Cổng thông tin của tỉnh Nghệ An](https://hcc.nghean.gov.vn/laws/detail/Nghi-dinh-so-335-2025-ND-CP-cua-Chinh-phu-Quy-dinh-ve-danh-gia-xep-loai-chat-luong-doi-voi-co-quan-hanh-chinh-nha-nuoc-va-cong-chuc-2104/?download=1&id=0) |
| Sổ tay hướng dẫn xây dựng bộ tiêu chí và triển khai đánh giá kết quả thực hiện nhiệm vụ công chức | Bộ Nội vụ, năm 2026 | Tài liệu hướng dẫn, gửi kèm Công văn 1087/BNV-CCVC | Cách lập danh mục và hệ số quy đổi, Bảng 1 đến Bảng 3 của Chương VI, yêu cầu đối với phần mềm ở Chương VIII | [File PDF do báo Tuổi Trẻ đăng](https://cdn.tuoitre.vn/471584752817336320/2026/2/11/so-tay-huong-dan-trien-khai-danh-gia-cong-chuc-1770780084290533084091.pdf) |
| Công văn 1087/BNV-CCVC về việc triển khai Nghị định 335/2025/NĐ-CP | Bộ Nội vụ, 05/02/2026 | Văn bản hành chính | Phần mềm theo dõi, đánh giá công chức và bộ tiêu chí hoàn thành trước 01/7/2026, kết nối với phần mềm quản lý văn bản và giao nhiệm vụ | [Trang đăng lại toàn văn](https://hethongphapluat.com/cong-van-1087-bnv-ccvc-nam-2026-trien-khai-nghi-dinh-335-2025-nd-cp-do-bo-noi-vu-ban-hanh.html) |
| Nghị định 27/2026/NĐ-CP quy định về Cơ sở dữ liệu quốc gia về cán bộ, công chức, viên chức | Chính phủ, 19/01/2026 | Từ 01/7/2026 | Tên các trường dữ liệu ở Phụ lục, gồm mục VI.3 về đánh giá, xếp loại chất lượng | [Bản scan đăng trên isos.gov.vn](https://isos.gov.vn/DATA/IMAGES/2026/03/05/43939-1020nghidinh27.pdf) |

Kiến nghị được giải quyết trong 07 ngày làm việc (Điều 22 Nghị định 335/2025/NĐ-CP). Ngày nghỉ và ngày làm bù được lấy từ bảng cấu hình của ứng dụng, theo thông báo hằng năm của Bộ Nội vụ.

## Bộ cấu hình mặc định

Các con số dưới đây nằm trong bảng cấu hình của ứng dụng, không viết cứng trong mã. Mỗi lần đổi cấu hình tạo một phiên bản mới, và mỗi kỳ đã chốt ghi phiên bản đã dùng.

| Giá trị | Ý nghĩa | Căn cứ |
|---|---|---|
| 30 điểm | Điểm tối đa của tiêu chí chung | Khoản 2 Điều 12 |
| 5, 5, 4 × 2,5, 4 × 2,5 | Điểm tối đa của từng tiêu chí chung | Mẫu số 01 ở Phụ lục II |
| 70 điểm | Điểm tối đa của tiêu chí kết quả thực hiện nhiệm vụ | Khoản 3 Điều 12 |
| 25% | Mức trừ cho mỗi lần làm lại và mỗi ngày chậm | Điểm b, c khoản 2 Điều 14, Bảng 2 và Bảng 3 của sổ tay |
| 50% | Điểm d, đ, e của lãnh đạo khi có tồn tại | Khoản 3 Điều 15 |
| 90, 70, 50 điểm | Ngưỡng xếp loại xuất sắc, tốt, hoàn thành | Khoản 1 đến khoản 4 Điều 20 |
| 20% | Tỷ lệ tối đa người hoàn thành xuất sắc nhiệm vụ, tính trên số người hoàn thành tốt nhiệm vụ | Điểm a khoản 5 Điều 20 |
| 25% | Tỷ lệ tối đa khi tổ chức có thành tích nổi trội | Điểm b khoản 5 Điều 20 |
| 06 tháng | Thời gian công tác tối thiểu để được xếp loại | Khoản 1 Điều 11 |
| Ngày 15/12 | Mốc chốt năm, việc có hạn sau ngày này tính vào năm sau | Khoản 2 Điều 19, mục 2 Chương VII của sổ tay |
| 07 ngày làm việc | Hạn giải quyết kiến nghị | Điều 22 |
| 100, 200, 300, 400, 500 điểm | Khung điểm của nhóm 1 đến nhóm 5 trong danh mục | Mục III Chương II của sổ tay |
| 50 ký tự | Độ dài tối thiểu của lý do khi báo không làm được, yêu cầu làm lại, xác nhận lý do khách quan, giao việc ngoài danh mục, giữ người làm, từ chối đề xuất hay sửa điểm | Lựa chọn của ứng dụng, không có trong văn bản |

## Cách hiểu ở những chỗ văn bản chưa rõ

1. **Số ngày chậm tiến độ.** Khoản 2 Điều 14 Nghị định ghi "mỗi lần chậm bị trừ 25% điểm tiến độ". Bảng 2 của sổ tay trừ 25% cho mỗi ngày chậm và đếm theo ngày lịch. Ứng dụng làm theo sổ tay: số ngày chậm bằng ngày hoàn thành trừ hạn hoàn thành. Việc hoàn thành sớm có số ngày chậm bằng 0.
2. **Điểm sau khi trừ.** Văn bản không nói phần đạt tiến độ hay phần đạt chất lượng của một việc có được âm hay không. Ứng dụng chặn ở 0. Ví dụ, việc chậm 5 ngày có phần đạt tiến độ bằng 0.
3. **Việc nhận thêm và việc đột xuất.** Hai loại việc này được tính ngoài tổng số việc giao ban đầu và được tính thêm điểm (khoản 1 Điều 18). Do đó, điểm số lượng, chất lượng và tiến độ có thể vượt 100%. Tiêu chí kết quả được chấm tối đa 70 điểm (khoản 3 Điều 12), nên ứng dụng chặn phần điểm này ở 70.
4. **Công chức lãnh đạo, quản lý.** Ứng dụng tính theo Điều 15 và Điều 16 Nghị định: b là điểm chất lượng, c là điểm tiến độ, d bằng 100% khi mọi công chức thuộc quyền đạt từ 50 điểm. Ví dụ ở mục 4.2 Chương VI của sổ tay đảo nhãn của b và c, và cho d bằng 50% dù giả thiết không có ai dưới 50 điểm.
5. **Tiêu chí chung.** Công chức tự chấm theo Mẫu số 01 (khoản 2 Điều 17). Mẫu chỉ có cột điểm tự chấm, còn cấp có thẩm quyền "nhận xét, xác nhận". Do đó, người đánh giá xác nhận điểm tự chấm. Muốn sửa điểm thì người đánh giá phải ghi lý do.
6. **Kỳ theo dõi.** Nghị định cho phép theo dõi, đánh giá theo tháng hoặc theo quý (khoản 4 Điều 3). Mẫu số 02 ghi điểm của 12 tháng. Ứng dụng mặc định kỳ tháng.
7. **Việc có hạn trong tháng 12.** Xếp loại năm được thực hiện trước ngày 15/12 (khoản 2 Điều 19). Theo mục 2 Chương VII của sổ tay, việc có hạn hoàn thành sau ngày 15/12 được chuyển sang đánh giá ở năm sau. Ứng dụng tính các việc này vào kỳ tháng 1 của năm sau.
8. **Thời gian công tác dưới 06 tháng.** Công chức công tác chưa đủ 06 tháng trong năm thì không xếp loại (khoản 1 Điều 11). Khoản 2 Điều 11 có ngoại lệ cho người nghỉ ốm, nghỉ thai sản, hoặc nghỉ việc riêng không hưởng lương nhưng vẫn làm việc từ 06 tháng trở lên. Khi đó, ứng dụng xếp loại theo điểm trung bình của các tháng làm việc thực tế.
9. **Làm tròn.** Sổ tay làm tròn từng ô của Bảng 1 đến Bảng 3 tới một chữ số thập phân, nhưng tỷ lệ a, b, c lại được tính từ giá trị chưa làm tròn. Ứng dụng tính bằng giá trị chính xác và chỉ làm tròn khi hiển thị. Cách này cho đúng kết quả của sổ tay: a = 89,6%, b = 68,8%, c = 41,7%.
10. **Điểm d của cấp phó.** Khoản 4 Điều 15 chấm cấp phó trong phạm vi được giao phụ trách. Cấp phó chưa được phân công phụ trách ai thì không có công chức nào dưới 50 điểm, nên d bằng 100%.
11. **Người vắng cả kỳ.** Điểm d xét mọi công chức thuộc phạm vi. Người có tháng vắng ghi nhận và không có điểm của kỳ thì không tính vào điểm d. Người không vắng mà chưa đủ dữ liệu thì d chưa tính được, và kỳ chưa chốt được.
12. **Hệ số của sản phẩm "Phát hành văn bản".** Ở mục III Chương II, sổ tay minh họa cách tính hệ số bằng Excel. Hình bảng tính ghi sản phẩm này 4 điểm và hệ số 0,8, giống bảng ví dụ ở Phụ lục IV. Câu ngay dưới hình lại ghi kết quả bằng 0,6. Danh mục đã phê duyệt của [dữ liệu mẫu](sample-data.md) chấm 4 điểm nên hệ số là 0,8. Danh mục chờ phê duyệt của năm sau và file mẫu để nhập danh mục chấm 3 điểm nên hệ số là 0,6, như câu ví dụ.
13. **Tỷ lệ người hoàn thành xuất sắc nhiệm vụ.** Điểm a khoản 5 Điều 20 tính tỷ lệ trên "tổng số công chức được xếp loại Hoàn thành tốt nhiệm vụ". Ứng dụng hiểu đúng chữ: người bị hạ từ xuất sắc vì vượt tỷ lệ cũng được xếp loại tốt nên cũng được tính. Với N là số người đủ điều kiện xếp loại, đạt từ 70 điểm, trong cùng cơ quan và cùng nhóm vị trí việc làm có nhiệm vụ tương đồng, số người xuất sắc tối đa là phần nguyên của N chia 6 (tỷ lệ 20%), hoặc của N chia 5 khi tổ chức có thành tích nổi trội (tỷ lệ 25%). Những người bằng điểm nhau ở ranh giới cùng được đề xuất mức tốt và được đánh dấu để người có thẩm quyền quyết định.
14. **Ngày hoàn thành của việc phải làm lại.** Bảng 2 và Bảng 3 của sổ tay ghi một ngày hoàn thành cho mỗi việc, kể cả việc phải làm lại hai lần. Văn bản không nói đó là ngày nộp lần đầu hay ngày nộp lần cuối. Ứng dụng lấy ngày công chức báo xong ở lần nộp được duyệt đạt, theo giờ máy chủ. Thời gian chờ người đánh giá duyệt không tính vào số ngày chậm.
15. **Công việc do công chức tự đăng ký.** Mục 2 Chương VIII của sổ tay yêu cầu phần mềm cho công chức đăng ký nhiệm vụ phát sinh. Mục 2 Chương V lại giao việc phân công nhiệm vụ phát sinh cho người đứng đầu. Do đó, công việc do công chức tự đăng ký chỉ vào bảng điểm sau khi người đánh giá chấp nhận. Công việc được chấp nhận được tính là việc đột xuất, ngoài tổng số việc giao ban đầu (khoản 1 Điều 18).
16. **Nhật ký công việc hằng ngày.** Mục 2 Chương VIII của sổ tay yêu cầu phần mềm cho công chức ghi nhật ký công việc hằng ngày, nhưng không nói nhật ký được dùng để tính điểm. Ứng dụng lưu nội dung và số giờ theo từng công việc để người đánh giá theo dõi, và không đưa số giờ vào điểm.
17. **Phần tự đánh giá trong Mẫu số 01.** Mẫu số 01 đặt ưu điểm (mục II.4) và hạn chế, khuyết điểm (mục II.5) trong phần công chức tự đánh giá. Theo khoản 2 Điều 17, công chức gửi phiếu cho cấp có thẩm quyền "nhận xét, xác nhận". Do đó, người đánh giá ghi mục II.6 "Ý kiến nhận xét" rồi xác nhận phiếu. Khoản 4 Điều 3 cũng giao cho cấp có thẩm quyền việc "chấm điểm", nên người đánh giá được sửa điểm tự chấm kèm lý do như cách hiểu 5.
18. **Thời điểm gửi và xác nhận phiếu.** Mục 3 Chương V của sổ tay ghi "Đến cuối kỳ đánh giá, công chức tự chấm điểm nhóm tiêu chí chung". Ứng dụng cho gửi phiếu từ ngày cuối của kỳ và cho xác nhận phiếu sau ngày cuối của kỳ. Lúc gửi và lúc xác nhận lấy theo giờ máy chủ.
19. **Mức của tháng.** Việc xếp loại chất lượng công chức được thực hiện theo năm công tác (khoản 1 Điều 19), nên ứng dụng không xếp loại tháng. Với mỗi tháng đã khóa, ứng dụng chỉ ghi mức tương ứng với điểm theo khoản 1 đến khoản 3 và điểm a khoản 4 Điều 20. Mức này chưa xét tỷ lệ người hoàn thành xuất sắc nhiệm vụ ở khoản 5 và các trường hợp ở điểm b, c, d khoản 4 Điều 20.
20. **Phiếu đã được xác nhận.** Văn bản không nói kết quả của tháng có được đổi sau khi cấp có thẩm quyền xác nhận hay không. Ứng dụng giữ nguyên công việc, đề xuất và điểm đ, e của người đó trong kỳ sau khi phiếu được xác nhận. Công việc chưa báo xong được tính vào số lượng được giao nhưng không tính vào số lượng hoàn thành (khoản 2 Điều 14). Phiếu của người đứng đầu và cấp phó chỉ được xác nhận khi phiếu của mọi công chức tính vào điểm d (điểm a khoản 3 Điều 15) đã được xác nhận, trừ người vắng cả kỳ. Nhờ đó, điểm d không đổi sau khi xác nhận.
21. **Tổng hợp quý, 06 tháng và năm.** Theo khoản 3 Điều 17, kết quả tháng được thông báo đến công chức và gửi về bộ phận tham mưu về tổ chức, cán bộ để tổng hợp quý, 06 tháng và năm. Ứng dụng báo tổng điểm cho từng công chức khi tổ chức cán bộ tổng hợp và khóa kết quả tháng. Nghị định không nói 06 tháng là sáu tháng nào. Điểm d khoản 2 Điều 23 dùng kết quả 06 tháng để xác định tiền thu nhập tăng thêm, tiền thưởng, nên ứng dụng tính cả 6 tháng đầu năm và 6 tháng cuối năm. Tên nút "Tổng hợp và khóa kết quả tháng" lấy chữ "Tổng hợp" từ tiêu đề mục 1 Chương VII của sổ tay. Sổ tay không nói tới việc khóa. Ứng dụng khóa kết quả đã tổng hợp để kết quả đã báo cho công chức không bị đổi.
22. **Người đánh giá và xếp loại người đứng đầu cơ quan.** Điểm a khoản 1 và điểm a khoản 2 Điều 10 giao việc theo dõi, đánh giá và xếp loại người đứng đầu cơ quan sử dụng công chức cho người đứng đầu cơ quan quản lý công chức. Nghị định và sổ tay không có việc ghi thay. Do đó, ứng dụng khai báo cơ quan quản lý và người đứng đầu cơ quan này. Người này giao, duyệt công việc, chấm điểm đ, e và xác nhận phiếu của người đứng đầu cơ quan, và không bị đánh giá trong ứng dụng. Theo điểm b khoản 2 Điều 10, người đứng đầu cơ quan quyết định xếp loại năm của cấp phó và của mọi công chức khác trong cơ quan, kể cả công chức các phòng. Người đứng đầu cơ quan không tự xếp loại mình, cấp phó không ghi được quyết định xếp loại.
23. **Thời điểm kiến nghị và người giải quyết.** Theo Điều 22, công chức có quyền kiến nghị sau khi nhận được thông báo kết quả đánh giá, xếp loại. Kết quả tháng được báo cho công chức khi tổ chức cán bộ tổng hợp và khóa kết quả, như cách hiểu 21. Do đó, ứng dụng nhận kiến nghị về tháng đã khóa và về năm đã có quyết định xếp loại. Điều 22 giao việc giải quyết cho "người có thẩm quyền đánh giá, xếp loại chất lượng công chức". Kiến nghị về kết quả tháng do người đánh giá giải quyết. Kiến nghị về xếp loại năm do người có thẩm quyền xếp loại theo khoản 2 Điều 10 giải quyết.
24. **Hạn giải quyết kiến nghị.** Điều 22 tính 07 ngày làm việc "kể từ ngày nhận được kiến nghị". Ứng dụng không tính ngày nhận, nên hạn là ngày làm việc thứ bảy sau ngày nhận. Ví dụ, kiến nghị nhận ngày thứ Sáu 20/11/2026 có hạn ngày 02/12/2026, vì thứ Bảy, Chủ nhật và ngày nghỉ 24/11/2026 không được tính.
25. **Kết quả tháng sau khi chấp nhận kiến nghị.** Văn bản không nói kết quả tháng được sửa thế nào khi kiến nghị được chấp nhận. Ứng dụng giữ nguyên kết quả cũ và thêm một phiên bản mới. Người giải quyết ghi điểm tiêu chí chung, điểm tiêu chí kết quả và lý do. Tổng điểm và mức theo điểm được tính theo cấu hình của tháng đó. Mọi số liệu tổng hợp và đề xuất xếp loại năm dùng phiên bản mới nhất.
26. **Quyết định mới về xếp loại năm.** Khoản 3 Điều 21 giao việc ban hành quyết định thay thế cho người đứng đầu cơ quan quản lý công chức khi phát hiện kết quả xếp loại không chính xác. Điều 22 lại giao việc giải quyết kiến nghị cho người có thẩm quyền xếp loại. Ứng dụng hiểu khoản 3 Điều 21 nói về sai sót được phát hiện ngoài kiến nghị. Do đó, khi chấp nhận kiến nghị về năm, người giải quyết ghi mức mới cùng số và ngày ký của quyết định mới. Quyết định thay thế theo khoản 3 Điều 21 chưa có trong ứng dụng và được ghi trong [ROADMAP.md](../ROADMAP.md).
27. **Mức của quyết định xếp loại năm.** Khoản 1 đến khoản 3 Điều 20 xác định mức theo điểm. Khoản 4 và khoản 6 Điều 20 hạ mức trong một số trường hợp. Do đó, tổ chức cán bộ chỉ đề xuất và người có thẩm quyền chỉ quyết định đúng mức này. Riêng người ở mức hoàn thành xuất sắc nhiệm vụ được xếp mức này hoặc mức hoàn thành tốt nhiệm vụ, vì số người xuất sắc bị giới hạn theo tỷ lệ ở khoản 5 Điều 20.
28. **Ý kiến của cấp ủy.** Điểm c khoản 1 Điều 21 lấy ý kiến của cấp ủy về người đứng đầu. Điểm c khoản 2 Điều 21 chỉ lấy ý kiến của cấp ủy về cấp phó của người đứng đầu. Với các công chức khác, điểm d khoản 2 Điều 21 chỉ căn cứ ý kiến tại cuộc họp và điểm trong năm. Do đó, hồ sơ chỉ cần ý kiến của cấp ủy với người đứng đầu và cấp phó của người đứng đầu cơ quan. Trưởng phòng thuộc quyền quản lý của người đứng đầu cơ quan nên không cần ý kiến này.
29. **Cơ quan tham mưu về tổ chức, cán bộ.** Khoản 2 Điều 13 giao việc tổng hợp danh mục sản phẩm cho cơ quan tham mưu về tổ chức, cán bộ của cơ quan quản lý công chức. Điểm d khoản 1 Điều 21 giao việc đề xuất mức xếp loại của người đứng đầu cơ quan cho cơ quan tham mưu của cấp có thẩm quyền xếp loại. Trong ứng dụng, cơ quan quản lý chỉ có người đứng đầu, như cách hiểu 22. Do đó, người có role `kpi.to-chuc-can-bo` của cơ quan làm cả hai việc này. Danh mục được trình thẳng người đứng đầu cơ quan quản lý để phê duyệt hoặc trả lại.
30. **Danh sách công khai.** Điểm đ khoản 1 và điểm đ khoản 2 Điều 21 yêu cầu thông báo công khai kết quả xếp loại trong cơ quan, ưu tiên trên môi trường điện tử. Văn bản không nói danh sách công khai gồm những gì. Ứng dụng công khai họ tên, chức vụ, đơn vị, mức xếp loại và số quyết định cho mọi công chức trong cơ quan. Điểm không được công khai.
31. **Điểm do người đánh giá sửa trên phiếu Mẫu số 01.** Mẫu số 01 chỉ có cột điểm tự chấm, như cách hiểu 5. Phiếu PDF giữ điểm tự chấm ở cột (4). Điểm đã sửa và lý do được in ở mục II.6, sau ý kiến nhận xét của người đánh giá. Điểm tiêu chí chung ở mục II.1 tính theo điểm đã sửa.

## Phần chỉ mô phỏng

- Đồng bộ kết quả lên Cơ sở dữ liệu quốc gia về cán bộ, công chức, viên chức (điểm d khoản 1 Điều 26 Nghị định 335/2025/NĐ-CP). Ứng dụng chuẩn bị dữ liệu theo các trường của mục VI.3 Phụ lục Nghị định 27/2026/NĐ-CP nhưng không gửi đi.
- Kết nối với phần mềm quản lý văn bản và giao nhiệm vụ.
- Chữ ký số chuyên dùng công vụ. Mục 2 Chương VIII của sổ tay cho phép thay bằng nhật ký phê duyệt. Ứng dụng dùng audit log của SaigonOS.
- Đánh giá, xếp loại tổ chức (Chương II Nghị định). Ứng dụng chỉ nhận mức xếp loại của tổ chức do người dùng nhập, để áp dụng khoản 6 Điều 20.
- Ý kiến của cấp ủy và biên bản họp xếp loại (Điều 21). Ứng dụng chỉ lưu file được tải lên.

## Trường dữ liệu theo Nghị định 27/2026/NĐ-CP

Điểm d khoản 1 Điều 26 Nghị định 335/2025/NĐ-CP yêu cầu đồng bộ kết quả đánh giá theo tháng hoặc quý và kết quả xếp loại năm. Mục VI.3 Phụ lục Nghị định 27/2026/NĐ-CP có 6 trường về đánh giá, xếp loại chất lượng. Bảng dưới ghi dữ liệu của ứng dụng cho từng trường.

| Trường ở mục VI.3 | Kết quả của kỳ tháng hoặc quý | Kết quả xếp loại năm |
|---|---|---|
| Từ ngày, tháng, năm | Ngày đầu của kỳ (`periods.due_from`) | Ngày đầu của kỳ sớm nhất trong năm có kết quả |
| Đến ngày, tháng, năm | Ngày cuối của kỳ (`periods.due_to`) | Ngày cuối của kỳ muộn nhất trong năm có kết quả |
| Kết quả đánh giá | Điểm của kỳ đã chốt (`period_results.total`) | Điểm trung bình các kỳ đã chốt (`annual_ratings.average`) |
| Năm xếp loại chất lượng | Không có | `annual_ratings.year` |
| Mức xếp loại chất lượng | Không có | `annual_ratings.level` của phiên bản mới nhất |
| Quyết định công nhận kết quả đánh giá, xếp loại chất lượng | Không có | Số và ngày ký của quyết định (`annual_ratings.decision_number`, `annual_ratings.decision_date`) |

Mức xếp loại được ghi bằng tên ở Điều 20 Nghị định 335/2025/NĐ-CP: `excellent` là Hoàn thành xuất sắc nhiệm vụ, `good` là Hoàn thành tốt nhiệm vụ, `pass` là Hoàn thành nhiệm vụ, `fail` là Không hoàn thành nhiệm vụ. Theo cách hiểu 7, kỳ tháng 1 bắt đầu từ ngày 16/12 năm trước và kỳ tháng 12 kết thúc ngày 15/12.
